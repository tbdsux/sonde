import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { QueryError } from "~/components/features/analytics/query-error";
import { IncidentTable } from "~/components/features/incidents/incident-table";
import { Skeleton } from "~/components/ui/skeleton";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/incidents/")({
  component: IncidentsPage,
});

function IncidentsPage() {
  const incidents = useQuery(orpc.incidents.list.queryOptions({ input: {}, refetchInterval: 10_000 }));

  return (
    <main className="space-y-4 p-6">
      <h1 className="text-2xl font-semibold">Incidents</h1>
      {incidents.isPending ? <Skeleton className="h-40 w-full" /> : null}
      {incidents.isError ? (
        <QueryError
          error={incidents.error}
          onRetry={() => {
            void incidents.refetch();
          }}
        />
      ) : null}
      {incidents.data?.length === 0 ? (
        <p className="text-muted-foreground">No incidents. Monitors open one when downtime is confirmed.</p>
      ) : null}
      {incidents.data && incidents.data.length > 0 ? <IncidentTable incidents={incidents.data} showMonitor /> : null}
    </main>
  );
}
