import { Add01Icon, Alert02Icon, ArrowLeft02Icon, HeartCheckIcon, PercentCircleIcon, PulseRectangle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ANALYTICS_RANGES, RANGE_SPECS } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckDashboard } from "~/components/features/analytics/check-dashboard";
import { CheckLogs } from "~/components/features/analytics/check-logs";
import { LatencySection } from "~/components/features/analytics/latency-section";
import { QueryError } from "~/components/features/analytics/query-error";
import { RangePicker } from "~/components/features/analytics/range-picker";
import { UptimeLegend, UptimeStrip } from "~/components/features/analytics/uptime-strip";
import { IncidentTable } from "~/components/features/incidents/incident-table";
import { EditMonitorSheet } from "~/components/features/monitors/edit-monitor-sheet";
import { MonitorBadges } from "~/components/features/monitors/monitor-badges";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { MonitorStatusPages } from "~/components/features/status-pages/monitor-status-pages";
import { Badge } from "~/components/ui/badge";
import { buttonVariants } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { MonitorDetailProvider, useMonitorDetail } from "~/contexts/monitor-detail-context";
import { formatUptime } from "~/lib/analytics-format";
import { memberCountLabel } from "~/lib/monitor-groups";
import { openRowLink } from "~/lib/row-link";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/monitors/$monitorId/")({
  component: MonitorDetailPage,
});

function MonitorDetailPage() {
  const { monitorId } = Route.useParams();
  const overview = useQuery(orpc.analytics.overview.queryOptions({ input: { monitorId }, refetchInterval: 30_000 }));
  // A monitor comes back with its resources.
  const monitor = overview.data?.find((row) => row.id === monitorId);
  const members = overview.data?.filter((row) => row.parentId === monitorId) ?? [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      {overview.isPending ? <Skeleton className="h-96 w-full" /> : null}
      {overview.isError ? (
        <QueryError
          error={overview.error}
          onRetry={() => {
            void overview.refetch();
          }}
        />
      ) : null}
      {overview.data && !monitor ? (
        <p className="text-muted-foreground">
          Monitor not found.{" "}
          <Link to="/monitors" className="underline">
            Back to monitors
          </Link>
        </p>
      ) : null}
      {monitor ? (
        <MonitorDetailProvider monitor={monitor} members={members}>
          <MonitorDetail />
        </MonitorDetailProvider>
      ) : null}
    </main>
  );
}

function MonitorDetail() {
  const { monitor, members, range, setRange } = useMonitorDetail();
  const isGroup = monitor.type === "group";
  const canManage = useCanManage();

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          {monitor.parentId ? <ParentLink monitorId={monitor.parentId} /> : null}
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold">{monitor.name}</h1>
            <StatusBadge status={monitor.status} />
            {isGroup ? null : <Badge variant="outline">{monitor.type}</Badge>}
          </div>
          <p className="truncate font-mono text-xs text-muted-foreground">
            {isGroup ? memberCountLabel(members.length) : (monitor.heartbeatUrl ?? monitor.targetUrl)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <RangePicker value={range} onChange={setRange} />
          {canManage ? <EditMonitorSheet monitorId={monitor.id} name={monitor.name} isGroup={isGroup} /> : null}
        </div>
      </div>
      <UptimeCards />
      <HealthCard />
      {/* A resource's own response time is charted in more detail by LatencySection below; a monitor has none. */}
      <CheckDashboard range={range} monitorId={monitor.id} showResponse={isGroup} />
      {isGroup ? <GroupMembers /> : null}
      <MonitorIncidents />
      <MonitorStatusPages />
      <MonitorBadges />
      {/* A monitor has no checks of its own: its resources' latency and logs are on their pages. */}
      {monitor.type === "heartbeat" || isGroup ? null : <LatencySection />}
      {/* Keyed by monitor too: the route component stays mounted when moving between monitors. */}
      {isGroup ? null : <CheckLogs key={`${monitor.id}-${range}`} />}
    </>
  );
}

// A resource's way back to its monitor. The name is only the label, so the link works before (or without) it.
function ParentLink({ monitorId }: { monitorId: string }) {
  const parent = useQuery(orpc.monitors.get.queryOptions({ input: { id: monitorId } }));

  return (
    <Link to="/monitors/$monitorId" params={{ monitorId }} className={buttonVariants({ variant: "ghost", size: "sm", className: "-ms-2.5" })}>
      <HugeiconsIcon icon={ArrowLeft02Icon} data-icon="inline-start" />
      {parent.data?.name ?? "Monitor"}
    </Link>
  );
}

function UptimeCards() {
  const { monitor } = useMonitorDetail();

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {ANALYTICS_RANGES.map((range) => (
        <Card key={range}>
          <CardHeader>
            <CardDescription>
              <HugeiconsIcon icon={PercentCircleIcon} />
              Uptime ({range})
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatUptime(monitor.uptime[range])}</CardTitle>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}

function HealthCard() {
  const { monitor, range } = useMonitorDetail();
  const bars = useQuery(
    orpc.analytics.uptimeBars.queryOptions({
      input: { monitorIds: [monitor.id], range },
      placeholderData: keepPreviousData,
      refetchInterval: 60_000,
    }),
  );
  const monitorBars = bars.data?.[monitor.id] ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={HeartCheckIcon} />
          Health ({range})
        </CardTitle>
        <CardDescription>
          <UptimeLegend />
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {bars.isPending ? <Skeleton className="h-8 w-full" /> : null}
        {bars.isError ? (
          <QueryError
            error={bars.error}
            onRetry={() => {
              void bars.refetch();
            }}
          />
        ) : null}
        {bars.data ? <UptimeStrip bars={monitorBars} stepSeconds={RANGE_SPECS[range].barSeconds} /> : null}
        {bars.data && monitorBars.every((bar) => bar.total === 0) ? (
          <p className="text-sm text-muted-foreground">No checks in this range yet.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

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

function GroupMembers() {
  const { monitor, members, range } = useMonitorDetail();
  const canManage = useCanManage();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={PulseRectangle01Icon} />
          Resources
        </CardTitle>
        <CardDescription>The monitor is down when any of these is down.</CardDescription>
        {canManage ? (
          <CardAction>
            <Link to="/monitors/$monitorId/resources/new" params={{ monitorId: monitor.id }} className={buttonVariants({ size: "sm" })}>
              <HugeiconsIcon icon={Add01Icon} data-icon="inline-start" />
              Add resource
            </Link>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {members.length === 0 ? (
          <p className="text-sm text-muted-foreground">No resources yet. Add the URLs, ports or heartbeats to check.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resource</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Uptime ({range})</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => (
                <TableRow key={member.id} className="cursor-pointer" onClick={openRowLink}>
                  <TableCell>
                    <Link to="/monitors/$monitorId" params={{ monitorId: member.id }} className="font-medium hover:underline">
                      {member.name}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <StatusBadge status={member.status} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatUptime(member.uptime[range])}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
