import { AlertDiamondIcon, CancelCircleIcon, ChartHistogramIcon, CheckListIcon, DashboardSpeed01Icon, HourglassIcon, Timer02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { IconSvgElement } from "@hugeicons/react";
import { RANGE_SPECS } from "@sonde/shared";
import type { AnalyticsRange } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "~/components/ui/chart";
import type { ChartConfig } from "~/components/ui/chart";
import { Skeleton } from "~/components/ui/skeleton";
import { formatBucket, formatMs } from "~/lib/analytics-format";
import { orpc } from "~/orpc/client";
import { QueryError } from "./query-error";

type CheckStats = Awaited<ReturnType<typeof orpc.analytics.dashboard.call>>;
type ChartProps = { stats: CheckStats; range: AnalyticsRange };

// Categorical slots 1-2 (teal, orange) and the status "critical" red, stepped per theme. Validated as pairs.
const TEAL = { light: "#00978a", dark: "#00a895" };
const CHECKS_CONFIG = {
  passed: { label: "Passed", theme: TEAL },
  failed: { label: "Failed", theme: { light: "#dc3c3d", dark: "#dc3c3d" } },
} satisfies ChartConfig;
const RESPONSE_CONFIG = {
  avg: { label: "Average", theme: TEAL },
  p95: { label: "p95", theme: { light: "#f47230", dark: "#e76624" } },
} satisfies ChartConfig;
const BY_MONITOR_CONFIG = { value: { label: "Average", theme: TEAL } } satisfies ChartConfig;
const FAILURES_CONFIG = { value: { label: "Failed checks", theme: CHECKS_CONFIG.failed.theme } } satisfies ChartConfig;
// Ranked bars show at most this many rows.
const TOP = 10;

// Recharts gives a missing point a null y.
function hasPoint(point: { y: number | null } | undefined) {
  return (point?.y ?? null) !== null;
}

function round(ms: number | null) {
  return ms === null ? null : Math.round(ms);
}

// "status_mismatch" -> "Status mismatch". Heartbeat misses and probe failures share one code list.
function causeLabel(code: string) {
  const words = code === "" ? "unknown" : code.replaceAll("_", " ");

  return words.charAt(0).toUpperCase() + words.slice(1);
}

type CheckDashboardProps = {
  range: AnalyticsRange;
  // Every monitor when absent; a group means its members.
  monitorId?: string;
  // Off where a monitor's own page already charts its response time in more detail.
  showResponse: boolean;
};

// Checks, failures and response times over the range, for every monitor or one monitor or group.
export function CheckDashboard({ range, monitorId, showResponse }: CheckDashboardProps) {
  const stats = useQuery(
    orpc.analytics.dashboard.queryOptions({
      input: { range, monitorId },
      placeholderData: keepPreviousData,
      refetchInterval: 60_000,
    }),
  );

  if (stats.isError) {
    return (
      <QueryError
        error={stats.error}
        onRetry={() => {
          void stats.refetch();
        }}
      />
    );
  }

  if (!stats.data) {
    return <Skeleton className={showResponse ? "h-[40rem] w-full" : "h-96 w-full"} />;
  }

  return (
    <>
      <CheckTiles stats={stats.data} range={range} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ChecksChart stats={stats.data} range={range} />
        {showResponse ? (
          <>
            <ResponseTimeChart stats={stats.data} range={range} />
            <RankedBars
              title="Slowest resources"
              icon={HourglassIcon}
              description="Average response, successful HTTP and TCP checks"
              empty="No successful checks in this range yet."
              config={BY_MONITOR_CONFIG}
              rows={stats.data.responseByMonitor.map((row) => ({ label: row.name, value: Math.round(row.avgMs) }))}
              format={(value) => `${String(value)} ms`}
            />
          </>
        ) : null}
        <RankedBars
          title="Failures by cause"
          icon={AlertDiamondIcon}
          description="Failed checks in this range"
          empty="No failed checks in this range."
          config={FAILURES_CONFIG}
          rows={stats.data.failures.map((row) => ({ label: causeLabel(row.cause), value: row.count }))}
          format={(value) => value.toLocaleString()}
        />
      </div>
    </>
  );
}

function CheckTiles({ stats, range }: ChartProps) {
  const { total, down, avgMs, p95Ms } = stats.totals;
  const tiles = [
    [`Checks (${range})`, total.toLocaleString(), CheckListIcon],
    [`Failed checks (${range})`, total === 0 ? "—" : `${down.toLocaleString()} (${((down / total) * 100).toFixed(2)}%)`, CancelCircleIcon],
    [`Avg response (${range})`, formatMs(avgMs), Timer02Icon],
    [`p95 response (${range})`, formatMs(p95Ms), DashboardSpeed01Icon],
  ] as const;

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {tiles.map(([label, value, icon]) => (
        <Card key={label}>
          <CardHeader>
            <CardDescription>
              <HugeiconsIcon icon={icon} />
              {label}
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{value}</CardTitle>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}

function ChecksChart({ stats, range }: ChartProps) {
  const step = RANGE_SPECS[range].barSeconds;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={ChartHistogramIcon} />
          Checks
        </CardTitle>
        <CardDescription>Passed and failed checks</CardDescription>
      </CardHeader>
      <CardContent>
        {stats.totals.total === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No checks in this range yet.</p>
        ) : (
          <ChartContainer config={CHECKS_CONFIG} className="aspect-auto h-64 w-full">
            <BarChart
              accessibilityLayer
              data={stats.series.map((point) => ({
                label: formatBucket(point.start, step),
                passed: point.total - point.down,
                failed: point.down,
              }))}
              margin={{ left: 4, right: 12 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={32} />
              <YAxis tickLine={false} axisLine={false} width={48} allowDecimals={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <ChartLegend content={<ChartLegendContent />} />
              {/* The card-colored stroke is the 2px surface gap between stacked segments. */}
              {(["passed", "failed"] as const).map((key) => (
                <Bar
                  key={key}
                  dataKey={key}
                  stackId="checks"
                  fill={`var(--color-${key})`}
                  stroke="var(--card)"
                  strokeWidth={2}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              ))}
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

function ResponseTimeChart({ stats, range }: ChartProps) {
  const step = RANGE_SPECS[range].barSeconds;
  const { avgMs, p95Ms } = stats.totals;

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={DashboardSpeed01Icon} />
          Response time (ms)
        </CardTitle>
        {/* The values in text too: the p95 orange is below 3:1 contrast on the light surface. */}
        <CardDescription>
          {avgMs === null ? "Successful HTTP and TCP checks" : `Average ${formatMs(avgMs)} · p95 ${formatMs(p95Ms)}, successful HTTP and TCP checks`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {avgMs === null ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No successful checks in this range yet.</p>
        ) : (
          <ChartContainer config={RESPONSE_CONFIG} className="aspect-auto h-64 w-full">
            <LineChart
              accessibilityLayer
              data={stats.series.map((point) => ({
                label: formatBucket(point.start, step),
                avg: round(point.avgMs),
                p95: round(point.p95Ms),
              }))}
              margin={{ left: 4, right: 12 }}
            >
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={32} />
              <YAxis tickLine={false} axisLine={false} width={48} />
              <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
              <ChartLegend content={<ChartLegendContent />} />
              {(["avg", "p95"] as const).map((key) => (
                <Line
                  key={key}
                  dataKey={key}
                  type="monotone"
                  stroke={`var(--color-${key})`}
                  strokeWidth={2}
                  // A point between two gaps draws no line, so it gets a dot (8px, 2px surface ring) to stay visible.
                  dot={({ cx, cy, index, points }) =>
                    hasPoint(points[index]) && !hasPoint(points[index - 1]) && !hasPoint(points[index + 1]) ? (
                      <circle key={index} cx={cx} cy={cy} r={4} fill={`var(--color-${key})`} stroke="var(--card)" strokeWidth={2} />
                    ) : (
                      <g key={index} />
                    )
                  }
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

type RankedBarsProps = {
  title: string;
  icon: IconSvgElement;
  description: string;
  empty: string;
  config: ChartConfig;
  rows: { label: string; value: number }[];
  format: (value: number) => string;
};

// Largest first, one hue, the value printed at each bar's end.
function RankedBars({ title, icon, description, empty, config, rows, format }: RankedBarsProps) {
  const top = rows.slice(0, TOP);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <HugeiconsIcon icon={icon} />
          {title}
        </CardTitle>
        <CardDescription>
          {description}
          {rows.length > TOP ? ` (top ${String(TOP)} of ${String(rows.length)})` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {top.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ChartContainer config={config} className="aspect-auto w-full" style={{ height: top.length * 36 + 8 }}>
            <BarChart accessibilityLayer data={top} layout="vertical" margin={{ left: 4, right: 64 }}>
              <XAxis type="number" dataKey="value" hide />
              <YAxis
                type="category"
                dataKey="label"
                tickLine={false}
                axisLine={false}
                width={140}
                tickFormatter={(label: string) => (label.length > 20 ? `${label.slice(0, 19)}…` : label)}
              />
              <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
              <Bar dataKey="value" fill="var(--color-value)" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                <LabelList
                  dataKey="value"
                  position="right"
                  className="fill-foreground tabular-nums"
                  formatter={(value) => (typeof value === "number" ? format(value) : "")}
                />
              </Bar>
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
