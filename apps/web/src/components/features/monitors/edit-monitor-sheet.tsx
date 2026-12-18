import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EditSheet } from "~/components/edit-sheet";
import { QueryError } from "~/components/features/analytics/query-error";
import { MonitorForm } from "~/components/features/monitors/monitor-form";
import { Skeleton } from "~/components/ui/skeleton";
import { orpc } from "~/orpc/client";

export function EditMonitorSheet({ monitorId, name, isGroup }: { monitorId: string; name: string; isGroup: boolean }) {
  return (
    <EditSheet title={isGroup ? "Edit monitor" : "Edit resource"} description={name}>
      {(close) => <EditMonitorForm monitorId={monitorId} onSaved={close} />}
    </EditSheet>
  );
}

function EditMonitorForm({ monitorId, onSaved }: { monitorId: string; onSaved: () => void }) {
  const queryClient = useQueryClient();
  // Holds decrypted headers: dropped from the cache as soon as the sheet closes.
  const monitor = useQuery(orpc.monitors.get.queryOptions({ input: { id: monitorId }, gcTime: 0 }));
  const update = useMutation(
    orpc.monitors.update.mutationOptions({
      onSuccess: async () => {
        // Monitor and resource names and targets show up across monitors, analytics, incidents and status pages.
        await queryClient.invalidateQueries();
        onSaved();
      },
    }),
  );

  if (monitor.isPending) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (monitor.isError) {
    return (
      <QueryError
        error={monitor.error}
        onRetry={() => {
          void monitor.refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {monitor.data.heartbeatUrl ? (
        <p className="text-sm break-all text-muted-foreground">
          Ping URL: <code>{monitor.data.heartbeatUrl}</code>
        </p>
      ) : null}
      <MonitorForm
        defaultValues={monitor.data.values}
        isEdit
        error={update.error}
        onSubmit={(values) => update.mutateAsync({ id: monitorId, values })}
      />
    </div>
  );
}
