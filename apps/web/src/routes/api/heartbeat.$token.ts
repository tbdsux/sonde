import { insertMonitorChecks } from "@sonde/clickhouse";
import { db, monitors, resolveOpenIncident } from "@sonde/db";
import { sendJob } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";
import { createFileRoute } from "@tanstack/react-router";
import { and, eq, sql } from "drizzle-orm";
import { getBoss } from "~/lib/queue";
import { createRateLimiter } from "~/lib/rate-limit";

// Generous for any cron, but stops one token from flooding monitor_checks.
const isAllowed = createRateLimiter({ limit: 60, windowMs: 60_000 });

// newHeartbeatToken(): 24 random bytes, base64url.
const TOKEN = /^[\w-]{32}$/;

// Push monitors: cron jobs GET or POST here; the heartbeat-sweep catches missed pings.
async function handlePing({ params }: { params: { token: string } }) {
  // Before the rate limiter and the database: arbitrary strings never become limiter keys or queries.
  if (!TOKEN.test(params.token)) {
    return new Response("Unknown heartbeat token", { status: 404 });
  }

  if (!isAllowed(params.token)) {
    return new Response("Too many requests", { status: 429 });
  }

  const checkedAt = new Date();
  // Pings during a pause still move last_heartbeat_at, so resuming doesn't flag a healthy cron as missed.
  const { row, incidentId } = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(monitors)
      .set({
        lastHeartbeatAt: checkedAt,
        lastCheckedAt: checkedAt,
        consecutiveFailures: 0,
        status: sql`CASE WHEN ${monitors.status} = 'paused' THEN 'paused'::monitor_status ELSE 'up'::monitor_status END`,
      })
      .where(and(eq(monitors.heartbeatToken, params.token), eq(monitors.type, "heartbeat")))
      .returning({ id: monitors.id, status: monitors.status });
    // A ping is a successful check: it ends any open incident. A no-op when none is open.
    const resolved = updated && updated.status !== "paused" ? await resolveOpenIncident(tx, updated.id) : null;

    return { row: updated, incidentId: resolved };
  });

  if (!row) {
    return new Response("Unknown heartbeat token", { status: 404 });
  }

  // The ping is committed: from here on, failures are logged rather than answered with a 500 the cron would retry.
  // shortcut: sonde_app and sonde_queue are separate databases, so a failed send here loses this recovery alert.
  if (incidentId) {
    logger.info({ monitorId: row.id, incidentId }, "heartbeat resumed, incident resolved");
    await getBoss()
      .then((boss) => sendJob(boss, "alert-dispatch", { kind: "incident_resolved", incidentId }))
      .catch((err: unknown) => {
        logger.error({ monitorId: row.id, incidentId, err }, "recovery alert not queued");
      });
  }

  if (row.status !== "paused") {
    await insertMonitorChecks([
      {
        monitorId: row.id,
        checkedAt,
        checkType: "heartbeat",
        status: "up",
        statusCode: 0,
        responseTimeMs: 0,
        dnsMs: 0,
        connectMs: 0,
        tlsMs: 0,
        ttfbMs: 0,
        tlsExpiryDays: -1,
        errorCode: "",
        errorMessage: "",
      },
    ]).catch((err: unknown) => {
      logger.error({ monitorId: row.id, err }, "heartbeat not recorded in ClickHouse");
    });
  }

  logger.debug({ monitorId: row.id }, "heartbeat received");

  return new Response("OK");
}

export const Route = createFileRoute("/api/heartbeat/$token")({
  server: {
    handlers: {
      GET: handlePing,
      POST: handlePing,
      HEAD: handlePing,
    },
  },
});
