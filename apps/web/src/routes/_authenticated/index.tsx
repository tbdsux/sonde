import { AlertCircleIcon, CheckmarkCircle02Icon, HeartCheckIcon, PercentCircleIcon, PulseRectangle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { RANGE_SPECS } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckDashboard } from "~/components/features/analytics/check-dashboard";
import { QueryError } from "~/components/features/analytics/query-error";
import { RangePicker } from "~/components/features/analytics/range-picker";
import { UptimeLegend, UptimeStrip } from "~/components/features/analytics/uptime-strip";
import { StatusBadge } from "~/components/features/monitors/status-badge";
import { Badge } from "~/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Skeleton } from "~/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { DashboardFiltersProvider, useDashboardFilters } from "~/contexts/dashboard-filters-context";
import type { MonitorWithUptime } from "~/contexts/monitor-detail-context";
import { formatMs, formatUptime } from "~/lib/analytics-format";
import { nestMonitors } from "~/lib/monitor-groups";
import { openRowLink } from "~/lib/row-link";
import { orpc } from "~/orpc/client";

export const Route = createFileRoute("/_authenticated/")({
  component: OverviewPage,
});

function OverviewPage() {
  return (
    <DashboardFiltersProvider>
      <Overview />
    </DashboardFiltersProvider>
  );
}

function Overview() {
  const { range, setRange } = useDashboardFilters();
  const overview = useQuery(orpc.analytics.overview.queryOptions({ input: {}, refetchInterval: 30_000 }));

  return (
    <main className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <RangePicker value={range} onChange={setRange} />
      </div>
      {overview.isPending ? <Skeleton className="h-64 w-full" /> : null}
      {overview.isError ? (
        <QueryError
          error={overview.error}
          onRetry={() => {
            void overview.refetch();
          }}
        />
      ) : null}
      {overview.data?.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HugeiconsIcon icon={PulseRectangle01Icon} />
            </EmptyMedia>
            <EmptyTitle>No monitors yet</EmptyTitle>
            <EmptyDescription>
              <Link to="/monitors/new">Create one</Link> to start checking.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
      {overview.data && overview.data.length > 0 ? (
        <>
          <SummaryCards monitors={overview.data} />
          <CheckDashboard range={range} showResponse />
          <MonitorHealthTable monitors={overview.data} />
        </>
      ) : null}
    </main>
  );
}

function SummaryCards({ monitors: rows }: { monitors: MonitorWithUptime[] }) {
  const { range } = useDashboardFilters();
  // Monitors only repeat their resources' numbers.
  const monitors = rows.filter((monitor) => monitor.type !== "group");
  const ratios = monitors.flatMap((monitor) => monitor.uptime[range] ?? []);
  const average = ratios.length === 0 ? null : ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
  const up = monitors.filter((monitor) => monitor.status === "up").length;
  const down = monitors.filter((monitor) => monitor.status === "down").length;
  const cards = [
    ["Resources", String(monitors.length), "text-primary", PulseRectangle01Icon],
    ["Up", String(up), up > 0 ? "text-success" : "", CheckmarkCircle02Icon],
    ["Down", String(down), down > 0 ? "text-destructive" : "", AlertCircleIcon],
    [`Average uptime (${range})`, formatUptime(average), "", PercentCircleIcon],
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {cards.map(([label, value, tone, icon]) => (
        <Card key={label}>
          <CardHeader>
            <CardDescription>
              <HugeiconsIcon icon={icon} />
              {label}
            </CardDescription>
            <CardTitle className={`text-2xl tabular-nums ${tone}`}>{value}</CardTitle>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}

function MonitorHealthTable({ monitors }: { monitors: MonitorWithUptime[] }) {
  const { range } = useDashboardFilters();
  const bars = useQuery(
    orpc.analytics.uptimeBars.queryOptions({
      // shortcut: one request for at most 200 monitors (the procedure's cap); page the table beyond that.
      input: { monitorIds: monitors.slice(0, 200).map((monitor) => monitor.id), range },
      placeholderData: keepPreviousData,
      refetchInterval: 60_000,
    }),
  );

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
      <CardContent>
        {bars.isError ? (
          <QueryError
            error={bars.error}
            onRetry={() => {
              void bars.refetch();
            }}
          />
        ) : null}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Monitor</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-1/2">Health</TableHead>
              <TableHead className="text-right">Uptime</TableHead>
              <TableHead className="text-right">Avg response (24h)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {nestMonitors(monitors).map(({ monitor, isMember }) => (
              <TableRow key={monitor.id} className="cursor-pointer" onClick={openRowLink}>
                <TableCell className={isMember ? "pl-8" : undefined}>
                  <Link
                    to="/monitors/$monitorId"
                    params={{ monitorId: monitor.id }}
                    className="font-medium hover:underline"
                  >
                    {monitor.name}
                  </Link>
                  {isMember ? (
                    <div className="pt-1">
                      <Badge variant="outline">{monitor.type}</Badge>
                    </div>
                  ) : null}
                </TableCell>
                <TableCell>
                  <StatusBadge status={monitor.status} />
                </TableCell>
                <TableCell>
                  {bars.data?.[monitor.id] ? (
                    <UptimeStrip bars={bars.data[monitor.id] ?? []} stepSeconds={RANGE_SPECS[range].barSeconds} />
                  ) : (
                    <Skeleton className="h-8 w-full" />
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatUptime(monitor.uptime[range])}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {monitor.type === "heartbeat" ? "—" : formatMs(monitor.avgResponseMs24h)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
