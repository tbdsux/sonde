import { Add01Icon, Delete02Icon, FlashIcon, PauseIcon, PlayIcon, PulseRectangle01Icon, Refresh01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { memberCountLabel, membersByGroup, nestMonitors } from "~/lib/monitor-groups";
import { openRowLink } from "~/lib/row-link";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/monitors/")({
  component: MonitorsPage,
});

type Monitor = Awaited<ReturnType<typeof orpc.monitors.list.call>>[number];

function formatAgo(date: Date | null) {
  if (!date) {
    return "never";
  }

  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));

  if (seconds < 120) {
    return `${String(seconds)}s ago`;
  }

  return seconds < 7200 ? `${String(Math.round(seconds / 60))}m ago` : `${String(Math.round(seconds / 3600))}h ago`;
}

function MonitorsPage() {
  // Polls so check results show up without a reload.
  const monitors = useQuery(orpc.monitors.list.queryOptions({ refetchInterval: 5000 }));
  const memberCounts = new Map([...membersByGroup(monitors.data ?? [])].map(([groupId, members]) => [groupId, members.length]));
  const canManage = useCanManage();

  return (
    <main className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Monitors</h1>
        {canManage ? (
          <Button asChild>
            <Link to="/monitors/new">
              <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
              New monitor
            </Link>
          </Button>
        ) : null}
      </div>
      {monitors.isPending ? <Skeleton className="h-40 w-full" /> : null}
      {monitors.isError ? (
        <div className="flex items-center gap-4 text-sm">
          <span className="text-destructive">Couldn't load monitors: {monitors.error.message}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void monitors.refetch();
            }}
          >
            <HugeiconsIcon icon={Refresh01Icon} data-icon="inline-start" />
            Retry
          </Button>
        </div>
      ) : null}
      {monitors.data?.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={PulseRectangle01Icon} />
            </EmptyMedia>
            <EmptyTitle>No monitors yet</EmptyTitle>
            <EmptyDescription>Create one to start checking.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
      {monitors.data && monitors.data.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Target</TableHead>
              <TableHead>Every</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last check</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {nestMonitors(monitors.data).map(({ monitor, isMember }) => (
              <TableRow key={monitor.id} className="cursor-pointer" onClick={openRowLink}>
                <TableCell className={isMember ? "pl-8" : undefined}>
                  <Link to="/monitors/$monitorId" params={{ monitorId: monitor.id }} className="font-medium hover:underline">
                    {monitor.name}
                  </Link>
                  <div className="flex flex-wrap gap-1 pt-1">
                    <Badge variant="outline">{monitor.type}</Badge>
                    {monitor.tags.map((tag) => (
                      <Badge key={tag} variant="secondary">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                {monitor.type === "group" ? (
                  <>
                    <TableCell className="text-muted-foreground">{memberCountLabel(memberCounts.get(monitor.id) ?? 0)}</TableCell>
                    <TableCell>—</TableCell>
                    <TableCell>
                      <StatusBadge status={monitor.status} />
                    </TableCell>
                    <TableCell>—</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="max-w-xs truncate font-mono text-xs">
                      {monitor.heartbeatUrl ?? monitor.targetUrl}
                    </TableCell>
                    <TableCell>{monitor.intervalSeconds}s</TableCell>
                    <TableCell>
                      <StatusBadge status={monitor.status} />
                    </TableCell>
                    <TableCell>{formatAgo(monitor.lastCheckedAt)}</TableCell>
                  </>
                )}
                <TableCell className="text-right">{canManage ? <MonitorActions monitor={monitor} /> : null}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </main>
  );
}

function MonitorActions({ monitor }: { monitor: Monitor }) {
  const queryClient = useQueryClient();
  // Pausing or deleting a monitor shows on the dashboard, incidents and status pages too, not only in this list.
  const onSuccess = () => queryClient.invalidateQueries();
  const togglePause = useMutation(orpc.monitors.togglePause.mutationOptions({ onSuccess }));
  const triggerCheck = useMutation(orpc.monitors.triggerCheck.mutationOptions({ onSuccess }));
  const remove = useMutation(orpc.monitors.delete.mutationOptions({ onSuccess }));
  const error = togglePause.error ?? triggerCheck.error ?? remove.error;
  const isPaused = monitor.status === "paused";
  const isGroup = monitor.type === "group";

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-2">
        {monitor.type === "heartbeat" || isGroup ? null : (
          <Button
            variant="outline"
            size="sm"
            disabled={isPaused || triggerCheck.isPending}
            onClick={() => {
              triggerCheck.mutate({ id: monitor.id });
            }}
          >
            <HugeiconsIcon icon={FlashIcon} data-icon="inline-start" />
            {triggerCheck.isSuccess && !triggerCheck.data.queued ? "Already queued" : "Check now"}
          </Button>
        )}
        {isGroup ? null : (
          <Button
            variant="outline"
            size="sm"
            disabled={togglePause.isPending}
            onClick={() => {
              togglePause.mutate({ id: monitor.id });
            }}
          >
            <HugeiconsIcon icon={isPaused ? PlayIcon : PauseIcon} data-icon="inline-start" />
            {isPaused ? "Resume" : "Pause"}
          </Button>
        )}
        <Button
          variant="destructive"
          size="sm"
          disabled={remove.isPending}
          onClick={() => {
            const consequence = isGroup ? "Its monitors stay, ungrouped." : "Its incidents are deleted too.";

            if (window.confirm(`Delete "${monitor.name}"? ${consequence}`)) {
              remove.mutate({ id: monitor.id });
            }
          }}
        >
          <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
          Delete
        </Button>
      </div>
      {error ? <span className="text-xs text-destructive">{error.message}</span> : null}
    </div>
  );
}
