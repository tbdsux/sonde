import { Add01Icon, Delete02Icon, FlashIcon, PauseIcon, PlayIcon, PulseRectangle01Icon, Refresh01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { Badge } from "~/components/ui/badge";
import { Button, buttonVariants } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardLink, CardTitle } from "~/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Skeleton } from "~/components/ui/skeleton";
import { memberCountLabel, membersByGroup } from "~/lib/monitor-groups";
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
  const canManage = useCanManage();
  const members = membersByGroup(monitors.data ?? []);
  // Every resource belongs to a monitor, so the top level is the monitors.
  const groups = (monitors.data ?? []).filter((monitor) => monitor.parentId === null);

  return (
    <main className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Monitors</h1>
        {canManage ? (
          <Link to="/monitors/new" className={buttonVariants()}>
            <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
            New monitor
          </Link>
        ) : null}
      </div>
      {monitors.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : null}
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
        <div className="space-y-8">
          {groups.map((group) => {
            const groupMembers = members.get(group.id) ?? [];

            return (
              <section key={group.id} className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold">
                    <Link to="/monitors/$monitorId" params={{ monitorId: group.id }} className="hover:underline">
                      {group.name}
                    </Link>
                  </h2>
                  <StatusBadge status={group.status} />
                  <span className="text-sm text-muted-foreground">{memberCountLabel(groupMembers.length)}</span>
                  {group.tags.map((tag) => (
                    <Badge key={tag} variant="secondary">
                      {tag}
                    </Badge>
                  ))}
                  {canManage ? <MonitorActions monitor={group} /> : null}
                </div>
                {groupMembers.length > 0 ? (
                  <MonitorGrid monitors={groupMembers} canManage={canManage} />
                ) : (
                  <p className="text-sm text-muted-foreground">No resources yet: nothing is checked.</p>
                )}
              </section>
            );
          })}
        </div>
      ) : null}
    </main>
  );
}

function MonitorGrid({ monitors, canManage }: { monitors: Monitor[]; canManage: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {monitors.map((monitor) => (
        <MonitorCard key={monitor.id} monitor={monitor} canManage={canManage} />
      ))}
    </div>
  );
}

function MonitorCard({ monitor, canManage }: { monitor: Monitor; canManage: boolean }) {
  return (
    <Card className="transition-shadow hover:ring-foreground/20">
      <CardHeader>
        <CardTitle className="min-w-0 truncate">
          <CardLink render={<Link to="/monitors/$monitorId" params={{ monitorId: monitor.id }} />}>{monitor.name}</CardLink>
        </CardTitle>
        <CardDescription className="min-w-0 truncate font-mono text-xs">{monitor.heartbeatUrl ?? monitor.targetUrl}</CardDescription>
        <CardAction>
          <StatusBadge status={monitor.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-1">
        <Badge variant="outline">{monitor.type}</Badge>
        {monitor.tags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
          </Badge>
        ))}
      </CardContent>
      <CardContent className="text-xs text-muted-foreground">
        Every {monitor.intervalSeconds}s · checked {formatAgo(monitor.lastCheckedAt)}
      </CardContent>
      {canManage ? (
        <CardFooter>
          <MonitorActions monitor={monitor} />
        </CardFooter>
      ) : null}
    </Card>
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
    <div className="flex flex-1 flex-wrap items-center gap-2">
        {isGroup ? (
          <Link to="/monitors/$monitorId/resources/new" params={{ monitorId: monitor.id }} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
            Add resource
          </Link>
        ) : null}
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
        {/* On a monitor this pauses or resumes all its resources. */}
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
        <Button
          variant="destructive"
          size="sm"
          className="ms-auto"
          disabled={remove.isPending}
          onClick={() => {
            const consequence = isGroup ? "Its resources and their incidents are deleted too." : "Its incidents are deleted too.";

            if (window.confirm(`Delete "${monitor.name}"? ${consequence}`)) {
              remove.mutate({ id: monitor.id });
            }
          }}
        >
          <HugeiconsIcon icon={Delete02Icon} data-icon="inline-start" />
          Delete
        </Button>
      {error ? <span className="basis-full text-xs text-destructive">{error.message}</span> : null}
    </div>
  );
}
