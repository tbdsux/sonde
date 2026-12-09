// Push monitors whose last ping is older than their interval. Each sweep (every minute) counts one
// failure, so retry_count is the grace period: with the default 2, a ping may be about two minutes late.
import { insertMonitorChecks } from "@sonde/clickhouse";
import { db, monitors } from "@sonde/db";
import type { PgBoss } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";
import { and, eq, inArray, sql } from "drizzle-orm";
import { applyCheckOutcome } from "../incident-engine";

export async function sweepHeartbeats(boss: PgBoss) {
  const overdue = await db
    .select()
    .from(monitors)
    .where(
      and(
        eq(monitors.type, "heartbeat"),
        inArray(monitors.status, ["up", "pending"]),
        sql`coalesce(${monitors.lastHeartbeatAt}, ${monitors.createdAt}) < now() - make_interval(secs => ${monitors.intervalSeconds})`,
      ),
    );

  // One monitor failing (DB or ClickHouse error) must not skip the misses of the others this minute.
  for (const monitor of overdue) {
    try {
      await recordMiss(boss, monitor);
    } catch (err) {
      logger.error({ monitorId: monitor.id, err }, "heartbeat miss not recorded");
    }
  }
}

async function recordMiss(boss: PgBoss, monitor: typeof monitors.$inferSelect) {
  const checkedAt = new Date();
  const errorMessage = monitor.lastHeartbeatAt ? `No ping since ${monitor.lastHeartbeatAt.toISOString()}` : "No ping received yet";
  const action = await applyCheckOutcome(boss, monitor, { status: "down", causeSummary: errorMessage, statusCode: 0, checkedAt });

  // One row per confirmed miss, so a ping that is merely late doesn't count against uptime.
  if (action === "open_incident") {
    await insertMonitorChecks([
      {
        monitorId: monitor.id,
        checkedAt,
        checkType: "heartbeat",
        status: "down",
        statusCode: 0,
        responseTimeMs: 0,
        dnsMs: 0,
        connectMs: 0,
        tlsMs: 0,
        ttfbMs: 0,
        tlsExpiryDays: -1,
        errorCode: "heartbeat_missed",
        errorMessage,
      },
    ]);
  }
}
