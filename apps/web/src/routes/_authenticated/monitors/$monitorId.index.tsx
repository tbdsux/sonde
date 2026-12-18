import { Add01Icon, HeartCheckIcon, PercentCircleIcon, PulseRectangle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ANALYTICS_RANGES, RANGE_SPECS } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckDashboard } from "~/components/features/analytics/check-dashboard";
import { LatencySection } from "~/components/features/analytics/latency-section";
import { QueryError } from "~/components/features/analytics/query-error";
import { UptimeLegend, UptimeStrip } from "~/components/features/analytics/uptime-strip";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { buttonVariants } from "~/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { formatUptime } from "~/lib/analytics-format";
import { openRowLink } from "~/lib/row-link";
import { useCanManage } from "~/lib/use-can-manage";
import { orpc } from "~/orpc/client";

// The Overview tab: uptime, health, checks and response times over the picked range, and a monitor's resources.
export const Route = createFileRoute("/_authenticated/monitors/$monitorId/")({
  component: MonitorOverview,
});

function MonitorOverview() {
  const { monitor, range } = useMonitorDetail();
  const isGroup = monitor.type === "group";

  return (
    <>
      <UptimeCards />
      <HealthCard />
      {/* A resource's own response time is charted in more detail by LatencySection below; a monitor has none. */}
      <CheckDashboard range={range} monitorId={monitor.id} showResponse={isGroup} />
      {isGroup ? <GroupMembers /> : null}
      {/* A monitor has no checks of its own, and a heartbeat no response time. */}
      {monitor.type === "heartbeat" || isGroup ? null : <LatencySection />}
    </>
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
