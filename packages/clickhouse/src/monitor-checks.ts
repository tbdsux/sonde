import { clickhouse } from "./client";

// One row of monitor_checks (packages/clickhouse/migrations/0001). Timings are per-phase durations in ms.
export interface MonitorCheckRow {
  monitorId: string;
  checkedAt: Date;
  checkType: "http" | "tcp" | "heartbeat";
  status: "up" | "down" | "degraded";
  statusCode: number;
  responseTimeMs: number;
  dnsMs: number;
  connectMs: number;
  tlsMs: number;
  ttfbMs: number;
  // -1 when there is no certificate (plain HTTP, TCP, heartbeat).
  tlsExpiryDays: number;
  errorCode: string;
  errorMessage: string;
}

export async function insertMonitorChecks(rows: MonitorCheckRow[]) {
  await clickhouse.insert({
    table: "monitor_checks",
    format: "JSONEachRow",
    values: rows.map((row) => ({
      monitor_id: row.monitorId,
      // DateTime64(3, 'UTC') text form: "2026-01-02 03:04:05.678".
      checked_at: row.checkedAt.toISOString().replace("T", " ").replace("Z", ""),
      check_type: row.checkType,
      status: row.status,
      status_code: row.statusCode,
      response_time_ms: row.responseTimeMs,
      dns_ms: row.dnsMs,
      connect_ms: row.connectMs,
      tls_ms: row.tlsMs,
      ttfb_ms: row.ttfbMs,
      tls_expiry_days: row.tlsExpiryDays,
      error_code: row.errorCode,
      error_message: row.errorMessage,
    })),
  });
}
