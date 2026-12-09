import { CheckmarkCircle02Icon, Clock01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { QueryError } from "~/components/features/analytics/query-error";
import { IncidentStatusBadge, incidentDuration } from "~/components/features/incidents/incident-table";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/incidents/$incidentId")({
  component: IncidentPage,
});

type Incident = Awaited<ReturnType<typeof orpc.incidents.get.call>>;

function IncidentPage() {
  const { incidentId } = Route.useParams();
  const incident = useQuery(orpc.incidents.get.queryOptions({ input: { id: incidentId }, refetchInterval: 10_000 }));

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      {incident.isPending ? <Skeleton className="h-96 w-full" /> : null}
      {incident.isError ? (
        <QueryError
          error={incident.error}
          onRetry={() => {
            void incident.refetch();
          }}
        />
      ) : null}
      {incident.data ? <IncidentDetail incident={incident.data} /> : null}
    </main>
  );
}

function IncidentDetail({ incident }: { incident: Incident }) {
  const canManage = useCanManage();
  const details = [
    ["Started", incident.startedAt.toLocaleString()],
    ["Resolved", incident.resolvedAt?.toLocaleString() ?? "Not yet"],
    ["Duration", incidentDuration(incident)],
    ["Cause", incident.causeSummary ?? "—"],
    ["Last status code", incident.lastStatusCode === null ? "—" : String(incident.lastStatusCode)],
    ["Acknowledged by", incident.acknowledgedBy ?? "—"],
  ];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">Incident</h1>
            <IncidentStatusBadge status={incident.status} />
          </div>
          <Link to="/monitors/$monitorId" params={{ monitorId: incident.monitorId }} className="text-sm text-muted-foreground hover:underline">
            {incident.monitorName}
          </Link>
        </div>
        {incident.status === "open" && canManage ? <AcknowledgeButton incidentId={incident.id} /> : null}
      </div>
      <Card>
        <CardContent>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
            {details.map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="text-muted-foreground">{term}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={Clock01Icon} />
            Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 border-l pl-4">
            {incident.events.map((event) => (
              <li key={event.id} className="space-y-1">
                <div className="flex items-center gap-2 text-sm">
                  <Badge variant="outline">{event.type.replace("_", " ")}</Badge>
                  <span className="tabular-nums text-muted-foreground">{event.createdAt.toLocaleString()}</span>
                </div>
                {event.message ? <p className="text-sm">{event.message}</p> : null}
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </>
  );
}

function AcknowledgeButton({ incidentId }: { incidentId: string }) {
  const queryClient = useQueryClient();
  const acknowledge = useMutation(
    orpc.incidents.acknowledge.mutationOptions({
      onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.incidents.key() }),
    }),
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        disabled={acknowledge.isPending}
        onClick={() => {
          acknowledge.mutate({ id: incidentId });
        }}
      >
        <HugeiconsIcon icon={CheckmarkCircle02Icon} data-icon="inline-start" />
        Acknowledge
      </Button>
      {acknowledge.error ? <span className="text-xs text-destructive">{acknowledge.error.message}</span> : null}
    </div>
  );
}
