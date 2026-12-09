// Typed analytics reads. Every value goes in through query_params, never string concatenation.
// Source per query: the hourly rollup for uptime bars, 7d+ uptime and 7d+ latency series; raw checks for the
// exact 24h numbers, the 24h latency series, range percentiles and timing breakdown (the rollup has no
// per-phase timings) and the logs.
import { RANGE_SPECS } from "@sonde/shared";
import type { AnalyticsRange } from "@sonde/shared";
import { z } from "zod";
import { bucketStarts, fillBuckets, uptimeRatio } from "./buckets";
import { clickhouse } from "./client";

// Latency counts successful checks only. Heartbeat rows carry no response time.
const SUCCESSFUL = "status = 'up' AND check_type != 'heartbeat'";

async function queryRows<T extends z.ZodType>(schema: T, query: string, params: Record<string, unknown>) {
  const result = await clickhouse.query({
    query,
    query_params: params,
    format: "JSONEachRow",
    // Counts are UInt64: return them as JSON numbers, not strings.
    clickhouse_settings: { output_format_json_quote_64bit_integers: 0 },
  });

  return z.array(schema).parse(await result.json());
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function hourFloor(seconds: number) {
  return Math.floor(seconds / 3_600) * 3_600;
}

// NaN (no successful checks) comes back as null.
const msOrNull = z.number().nullable();

export interface MonitorUptime {
  // Fraction of checks that were not down, 0..1; null without checks in the window.
  uptime: Record<AnalyticsRange, number | null>;
  avgResponseMs24h: number | null;
}

export const NO_UPTIME: MonitorUptime = {
  uptime: { "24h": null, "7d": null, "30d": null, "90d": null },
  avgResponseMs24h: null,
};

// Uptime per monitor over 24h (exact, raw) and 7d/30d/90d (hour-aligned, rollup). Monitors without checks are absent.
export async function getUptime(monitorIds: string[]) {
  if (monitorIds.length === 0) {
    return new Map<string, MonitorUptime>();
  }

  const now = nowSeconds();
  const [day, longer] = await Promise.all([
    queryRows(
      z.object({ monitor_id: z.string(), total: z.number(), down: z.number(), avg_ms: msOrNull }),
      `SELECT monitor_id, count() AS total, countIf(status = 'down') AS down,
              avgIf(response_time_ms, ${SUCCESSFUL}) AS avg_ms
       FROM monitor_checks
       WHERE monitor_id IN {ids:Array(UUID)} AND checked_at >= toDateTime({from:UInt32}, 'UTC')
       GROUP BY monitor_id`,
      { ids: monitorIds, from: now - RANGE_SPECS["24h"].seconds },
    ),
    queryRows(
      z.object({
        monitor_id: z.string(),
        total_7d: z.number(),
        down_7d: z.number(),
        total_30d: z.number(),
        down_30d: z.number(),
        total_90d: z.number(),
        down_90d: z.number(),
      }),
      `SELECT monitor_id,
              sumIf(total_checks, bucket >= toDateTime({from7d:UInt32}, 'UTC')) AS total_7d,
              sumIf(down_checks, bucket >= toDateTime({from7d:UInt32}, 'UTC')) AS down_7d,
              sumIf(total_checks, bucket >= toDateTime({from30d:UInt32}, 'UTC')) AS total_30d,
              sumIf(down_checks, bucket >= toDateTime({from30d:UInt32}, 'UTC')) AS down_30d,
              sum(total_checks) AS total_90d,
              sum(down_checks) AS down_90d
       FROM monitor_checks_hourly
       WHERE monitor_id IN {ids:Array(UUID)} AND bucket >= toDateTime({from90d:UInt32}, 'UTC')
       GROUP BY monitor_id`,
      {
        ids: monitorIds,
        from7d: hourFloor(now - RANGE_SPECS["7d"].seconds),
        from30d: hourFloor(now - RANGE_SPECS["30d"].seconds),
        from90d: hourFloor(now - RANGE_SPECS["90d"].seconds),
      },
    ),
  ]);
  const dayById = new Map(day.map((row) => [row.monitor_id, row]));
  const longerById = new Map(longer.map((row) => [row.monitor_id, row]));

  // Both queries' monitors: the two run concurrently, so a first check can land in one snapshot only.
  return new Map<string, MonitorUptime>(
    [...new Set([...dayById.keys(), ...longerById.keys()])].map((id) => {
      const today = dayById.get(id);
      const row = longerById.get(id);

      return [
        id,
        {
          uptime: {
            "24h": today ? uptimeRatio(today.total, today.down) : null,
            "7d": row ? uptimeRatio(row.total_7d, row.down_7d) : null,
            "30d": row ? uptimeRatio(row.total_30d, row.down_30d) : null,
            "90d": row ? uptimeRatio(row.total_90d, row.down_90d) : null,
          },
          avgResponseMs24h: today?.avg_ms ?? null,
        },
      ];
    }),
  );
}

export interface UptimeBar {
  // Unix seconds.
  start: number;
  total: number;
  down: number;
}

// Health strip per monitor: one bar per bucket of the range, empty buckets included. Every requested id is a key.
export async function getUptimeBars(monitorIds: string[], range: AnalyticsRange) {
  const step = RANGE_SPECS[range].barSeconds;
  const starts = bucketStarts(nowSeconds(), RANGE_SPECS[range].seconds, step);
  const rows = await queryRows(
    z.object({ monitor_id: z.string(), start: z.number(), total: z.number(), down: z.number() }),
    `SELECT monitor_id, intDiv(toUnixTimestamp(bucket), {step:UInt32}) * {step:UInt32} AS start,
            sum(total_checks) AS total, sum(down_checks) AS down
     FROM monitor_checks_hourly
     WHERE monitor_id IN {ids:Array(UUID)} AND bucket >= toDateTime({from:UInt32}, 'UTC')
     GROUP BY monitor_id, start`,
    { ids: monitorIds, step, from: starts[0] },
  );
  const byMonitor = new Map<string, UptimeBar[]>();

  for (const { monitor_id, ...bar } of rows) {
    byMonitor.set(monitor_id, [...(byMonitor.get(monitor_id) ?? []), bar]);
  }

  return Object.fromEntries(
    monitorIds.map((id) => [
      id,
      fillBuckets(starts, byMonitor.get(id) ?? [], (start): UptimeBar => ({ start, total: 0, down: 0 })),
    ]),
  );
}

// Response times from the rollup, counting only `probed` monitors: the rollup can't tell heartbeat pings (0 ms) apart.
const PROBED_AVG = "avgIfMergeIf(avg_response_ms, has({probed:Array(UUID)}, monitor_id))";
const PROBED_P95 = "quantileIfMergeIf(0.95)(p95_response_ms, has({probed:Array(UUID)}, monitor_id))";

export interface FleetPoint {
  // Unix seconds.
  start: number;
  total: number;
  down: number;
  avgMs: number | null;
  p95Ms: number | null;
}

// Dashboard numbers across monitors over the range: checks and response time per bucket, totals, average response
// per monitor, and failed checks by cause. `probedIds` (HTTP/TCP) is the subset whose response times count.
export async function getFleetStats(monitorIds: string[], probedIds: string[], range: AnalyticsRange) {
  const step = RANGE_SPECS[range].barSeconds;
  const starts = bucketStarts(nowSeconds(), RANGE_SPECS[range].seconds, step);
  const params = { ids: monitorIds, probed: probedIds, step, from: starts[0] };
  const where = "monitor_id IN {ids:Array(UUID)} AND bucket >= toDateTime({from:UInt32}, 'UTC')";
  const [series, [totals], monitors, causes] = await Promise.all([
    queryRows(
      z.object({ start: z.number(), total: z.number(), down: z.number(), avg_ms: msOrNull, p95_ms: msOrNull }),
      `SELECT intDiv(toUnixTimestamp(bucket), {step:UInt32}) * {step:UInt32} AS start,
              sum(total_checks) AS total, sum(down_checks) AS down, ${PROBED_AVG} AS avg_ms, ${PROBED_P95} AS p95_ms
       FROM monitor_checks_hourly WHERE ${where} GROUP BY start`,
      params,
    ),
    queryRows(
      z.object({ total: z.number(), down: z.number(), avg_ms: msOrNull, p95_ms: msOrNull }),
      `SELECT sum(total_checks) AS total, sum(down_checks) AS down, ${PROBED_AVG} AS avg_ms, ${PROBED_P95} AS p95_ms
       FROM monitor_checks_hourly WHERE ${where}`,
      params,
    ),
    queryRows(
      z.object({ monitor_id: z.string(), avg_ms: msOrNull }),
      `SELECT monitor_id, ${PROBED_AVG} AS avg_ms
       FROM monitor_checks_hourly WHERE ${where} GROUP BY monitor_id`,
      params,
    ),
    queryRows(
      z.object({ error_code: z.string(), count: z.number() }),
      `SELECT error_code, count() AS count
       FROM monitor_checks
       WHERE monitor_id IN {ids:Array(UUID)} AND checked_at >= toDateTime({from:UInt32}, 'UTC') AND status = 'down'
       GROUP BY error_code ORDER BY count DESC`,
      params,
    ),
  ]);
  const points = series.map(({ avg_ms, p95_ms, ...point }): FleetPoint => ({ ...point, avgMs: avg_ms, p95Ms: p95_ms }));

  return {
    series: fillBuckets(starts, points, (start): FleetPoint => ({ start, total: 0, down: 0, avgMs: null, p95Ms: null })),
    totals: { total: totals?.total ?? 0, down: totals?.down ?? 0, avgMs: totals?.avg_ms ?? null, p95Ms: totals?.p95_ms ?? null },
    monitors: monitors.map((row) => ({ monitorId: row.monitor_id, avgMs: row.avg_ms })),
    failures: causes.map((row) => ({ cause: row.error_code, count: row.count })),
  };
}

const latencyPointSchema = z.object({ start: z.number(), p50: msOrNull, p95: msOrNull, p99: msOrNull });

export type LatencyPoint = z.infer<typeof latencyPointSchema>;

// Percentile series (24h from raw checks, longer ranges from the rollup's quantile states), plus percentiles and
// the average per-phase timing breakdown over the whole range. `summary` is null without successful checks.
export async function getLatency(monitorId: string, range: AnalyticsRange) {
  const step = RANGE_SPECS[range].latencySeconds;
  const starts = bucketStarts(nowSeconds(), RANGE_SPECS[range].seconds, step);
  const params = { id: monitorId, step, from: starts[0] };
  const seriesQuery =
    range === "24h"
      ? `SELECT intDiv(toUnixTimestamp(checked_at), {step:UInt32}) * {step:UInt32} AS start,
                quantile(0.50)(response_time_ms) AS p50,
                quantile(0.95)(response_time_ms) AS p95,
                quantile(0.99)(response_time_ms) AS p99
         FROM monitor_checks
         WHERE monitor_id = {id:UUID} AND checked_at >= toDateTime({from:UInt32}, 'UTC') AND ${SUCCESSFUL}
         GROUP BY start`
      : `SELECT intDiv(toUnixTimestamp(bucket), {step:UInt32}) * {step:UInt32} AS start,
                quantileIfMerge(0.50)(p50_response_ms) AS p50,
                quantileIfMerge(0.95)(p95_response_ms) AS p95,
                quantileIfMerge(0.99)(p99_response_ms) AS p99
         FROM monitor_checks_hourly
         WHERE monitor_id = {id:UUID} AND bucket >= toDateTime({from:UInt32}, 'UTC')
         GROUP BY start
         HAVING sum(up_checks) > 0`;
  const [series, [summary]] = await Promise.all([
    queryRows(latencyPointSchema, seriesQuery, params),
    queryRows(
      z.object({
        count: z.number(),
        p50: msOrNull,
        p95: msOrNull,
        p99: msOrNull,
        dns: msOrNull,
        connect: msOrNull,
        tls: msOrNull,
        ttfb: msOrNull,
        total: msOrNull,
      }),
      `SELECT count() AS count,
              quantile(0.50)(response_time_ms) AS p50,
              quantile(0.95)(response_time_ms) AS p95,
              quantile(0.99)(response_time_ms) AS p99,
              avg(dns_ms) AS dns, avg(connect_ms) AS connect, avg(tls_ms) AS tls, avg(ttfb_ms) AS ttfb,
              avg(response_time_ms) AS total
       FROM monitor_checks
       WHERE monitor_id = {id:UUID} AND checked_at >= toDateTime({from:UInt32}, 'UTC') AND ${SUCCESSFUL}`,
      params,
    ),
  ]);

  return {
    series: fillBuckets(starts, series, (start): LatencyPoint => ({ start, p50: null, p95: null, p99: null })),
    summary: summary && summary.count > 0 ? summary : null,
  };
}

// Newest first, offset-paged, within the range.
export async function getCheckLogs(monitorId: string, range: AnalyticsRange, page: number, pageSize: number) {
  const params = {
    id: monitorId,
    from: nowSeconds() - RANGE_SPECS[range].seconds,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  };
  const where = "monitor_id = {id:UUID} AND checked_at >= toDateTime({from:UInt32}, 'UTC')";
  const [rows, [count]] = await Promise.all([
    queryRows(
      z.object({
        checked_at_ms: z.number(),
        status: z.enum(["up", "down", "degraded"]),
        status_code: z.number(),
        response_time_ms: z.number(),
        error_code: z.string(),
        error_message: z.string(),
      }),
      `SELECT toUnixTimestamp64Milli(checked_at) AS checked_at_ms, status, status_code, response_time_ms,
              error_code, error_message
       FROM monitor_checks
       WHERE ${where}
       ORDER BY checked_at DESC
       LIMIT {limit:UInt32} OFFSET {offset:UInt32}`,
      params,
    ),
    queryRows(z.object({ total: z.number() }), `SELECT count() AS total FROM monitor_checks WHERE ${where}`, params),
  ]);

  return {
    total: count?.total ?? 0,
    rows: rows.map((row) => ({
      checkedAt: new Date(row.checked_at_ms),
      status: row.status,
      statusCode: row.status_code,
      responseTimeMs: row.response_time_ms,
      errorCode: row.error_code,
      errorMessage: row.error_message,
    })),
  };
}
