import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { QueryError } from "~/components/features/analytics/query-error";
import { IncidentTable } from "~/components/features/incidents/incident-table";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { orpc } from "~/orpc/client";

// The Incidents tab: a resource's incidents, or for a monitor its resources'.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId/incidents")({
  component: MonitorIncidents,
});

function MonitorIncidents() {
  const { monitor } = useMonitorDetail();
  const incidents = useQuery(orpc.incidents.list.queryOptions({ input: { monitorId: monitor.id }, refetchInterval: 30_000 }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={Alert02Icon} />
          Incidents
        </CardTitle>
      </CardHeader>
      <CardContent>
        {incidents.isPending ? <Skeleton className="h-24 w-full" /> : null}
        {incidents.isError ? (
          <QueryError
            error={incidents.error}
            onRetry={() => {
              void incidents.refetch();
            }}
          />
        ) : null}
        {incidents.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {monitor.type === "group" ? "No incidents for this monitor's resources." : "No incidents for this resource."}
          </p>
        ) : null}
        {incidents.data && incidents.data.length > 0 ? (
          <IncidentTable incidents={incidents.data} showMonitor={monitor.type === "group"} />
        ) : null}
      </CardContent>
    </Card>
  );
}
