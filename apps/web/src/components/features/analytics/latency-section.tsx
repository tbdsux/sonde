import { ChartColumnIcon, DashboardSpeed01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { RANGE_SPECS } from "@sonde/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import type { DotItemDotProps } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "~/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "~/components/ui/chart";
import type { ChartConfig } from "~/components/ui/chart";
import { Skeleton } from "~/components/ui/skeleton";
import { useMonitorDetail } from "~/contexts/monitor-detail-context";
import { formatBucket, formatMs } from "~/lib/analytics-format";
import { orpc } from "~/orpc/client";
import { QueryError } from "./query-error";

// Categorical slots 1-3 (teal, orange, violet), stepped per theme. Validated all-pairs.
const PERCENTILE_CONFIG = {
  p50: { label: "p50", theme: { light: "#00978a", dark: "#00a895" } },
  p95: { label: "p95", theme: { light: "#f47230", dark: "#e76624" } },
  p99: { label: "p99", theme: { light: "#6a4ce2", dark: "#9887ef" } },
} satisfies ChartConfig;

const BREAKDOWN_CONFIG = {
  ms: { label: "Average", theme: { light: "#00978a", dark: "#00a895" } },
} satisfies ChartConfig;

function round(ms: number | null) {
  return ms === null ? null : Math.round(ms);
}

// Lines skip empty buckets, so a point between two gaps draws nothing: mark just those points with a dot.
function IsolatedDot({ points, index, cx, cy, stroke }: DotItemDotProps) {
  const isolated = points[index - 1]?.y == null && points[index + 1]?.y == null;

  return isolated && cx !== undefined && cy !== undefined ? <circle cx={cx} cy={cy} r={2.5} fill={stroke} /> : null;
}

// Response-time percentiles and timing breakdown over successful checks in the selected range.
export function LatencySection() {
  const { monitor, range } = useMonitorDetail();
  const latency = useQuery(
    orpc.analytics.latency.queryOptions({
      input: { monitorId: monitor.id, range },
      placeholderData: keepPreviousData,
      refetchInterval: 60_000,
    }),
  );
  const step = RANGE_SPECS[range].latencySeconds;
  const summary = latency.data?.summary;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={DashboardSpeed01Icon} />
            Response time (ms)
          </CardTitle>
          <CardDescription>
            {summary
              ? `p50 ${formatMs(summary.p50)} · p95 ${formatMs(summary.p95)} · p99 ${formatMs(summary.p99)} over ${String(summary.count)} successful checks`
              : "Percentiles over successful checks only"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {latency.isPending ? <Skeleton className="h-64 w-full" /> : null}
          {latency.isError ? (
            <QueryError
              error={latency.error}
              onRetry={() => {
                void latency.refetch();
              }}
            />
          ) : null}
          {latency.data && !summary ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No successful checks in this range yet.</p>
          ) : null}
          {latency.data && summary ? (
            <ChartContainer config={PERCENTILE_CONFIG} className="aspect-auto h-64 w-full">
              <LineChart
                accessibilityLayer
                data={latency.data.series.map((point) => ({
                  label: formatBucket(point.start, step),
                  p50: round(point.p50),
                  p95: round(point.p95),
                  p99: round(point.p99),
                }))}
                margin={{ left: 4, right: 12 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={32} />
                <YAxis tickLine={false} axisLine={false} width={48} />
                <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
                <ChartLegend content={<ChartLegendContent />} />
                {(["p50", "p95", "p99"] as const).map((key) => (
                  <Line
                    key={key}
                    dataKey={key}
                    type="monotone"
                    stroke={`var(--color-${key})`}
                    strokeWidth={2}
                    dot={IsolatedDot}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ChartContainer>
          ) : null}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>
            <HugeiconsIcon icon={ChartColumnIcon} />
            Timing breakdown (ms)
          </CardTitle>
          <CardDescription>Average per phase, successful checks</CardDescription>
        </CardHeader>
        <CardContent>
          {latency.isPending ? <Skeleton className="h-64 w-full" /> : null}
          {latency.data && !summary ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No timings yet.</p>
          ) : null}
          {summary ? (
            <ChartContainer config={BREAKDOWN_CONFIG} className="aspect-auto h-64 w-full">
              <BarChart
                accessibilityLayer
                data={[
                  { phase: "DNS", ms: round(summary.dns) },
                  { phase: "Connect", ms: round(summary.connect) },
                  { phase: "TLS", ms: round(summary.tls) },
                  { phase: "TTFB", ms: round(summary.ttfb) },
                  { phase: "Total", ms: round(summary.total) },
                ]}
                margin={{ left: 4, right: 12 }}
              >
                <CartesianGrid vertical={false} />
                <XAxis dataKey="phase" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={48} />
                <ChartTooltip content={<ChartTooltipContent hideIndicator />} />
                <Bar dataKey="ms" fill="var(--color-ms)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ChartContainer>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
