import { Add01Icon, Delete02Icon, Notification03Icon, SentIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { EditChannelSheet } from "~/components/features/alerts/edit-channel-sheet";
import { QueryError } from "~/components/features/analytics/query-error";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { openRowLink } from "~/lib/row-link";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/alerts/")({
  component: AlertsPage,
});

type Channel = Awaited<ReturnType<typeof orpc.alerts.listChannels.call>>[number];

const TYPE_LABELS = { webhook: "Webhook", discord: "Discord", telegram: "Telegram", smtp: "Email (SMTP)" };

function AlertsPage() {
  const channels = useQuery(orpc.alerts.listChannels.queryOptions());
  const canManage = useCanManage();

  return (
    <main className="space-y-4 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Notification channels</h1>
          <p className="text-sm text-muted-foreground">Link channels to monitors in each monitor's settings.</p>
        </div>
        {canManage ? (
          <Button asChild>
            <Link to="/alerts/new">
              <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
              New channel
            </Link>
          </Button>
        ) : null}
      </div>
      {channels.isPending ? <Skeleton className="h-40 w-full" /> : null}
      {channels.isError ? (
        <QueryError
          error={channels.error}
          onRetry={() => {
            void channels.refetch();
          }}
        />
      ) : null}
      {channels.data?.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={Notification03Icon} />
            </EmptyMedia>
            <EmptyTitle>No channels yet</EmptyTitle>
            <EmptyDescription>Add one to get alerts.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
      {channels.data && channels.data.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {channels.data.map((channel) => (
              <TableRow key={channel.id} className="cursor-pointer" onClick={openRowLink}>
                <TableCell className="font-medium">{channel.name}</TableCell>
                <TableCell>{TYPE_LABELS[channel.type]}</TableCell>
                <TableCell>
                  <Badge variant={channel.isEnabled ? "secondary" : "outline"}>{channel.isEnabled ? "enabled" : "disabled"}</Badge>
                </TableCell>
                <TableCell className="text-right">{canManage ? <ChannelActions channel={channel} /> : null}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </main>
  );
}

function ChannelActions({ channel }: { channel: Channel }) {
  const queryClient = useQueryClient();
  const test = useMutation(orpc.alerts.testChannel.mutationOptions());
  const remove = useMutation(
    // Monitors cached with this channel's id would otherwise send it back on their next save.
    orpc.alerts.deleteChannel.mutationOptions({ onSuccess: () => queryClient.invalidateQueries() }),
  );
  const error = test.error ?? remove.error;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={test.isPending}
          onClick={() => {
            test.mutate({ id: channel.id });
          }}
        >
          <HugeiconsIcon icon={SentIcon} data-icon="inline-start" />
          {test.isSuccess ? "Test queued" : "Send test alert"}
        </Button>
        <EditChannelSheet channelId={channel.id} name={channel.name} />
        <Button
          variant="destructive"
          size="sm"
          disabled={remove.isPending}
          onClick={() => {
            if (window.confirm(`Delete "${channel.name}"? Monitors stop alerting through it.`)) {
              remove.mutate({ id: channel.id });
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
