// Applies check outcomes to monitors and incidents, and enqueues the alerts.
import { db, monitors, openIncident, resolveOpenIncident } from "@sonde/db";
import type { PgBoss } from "@sonde/queue";
import { sendJob } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";
import { and, eq, isNull } from "drizzle-orm";
import type { CheckAction } from "./incident-state";
import { nextState, sslAlertDecision } from "./incident-state";

type Monitor = typeof monitors.$inferSelect;

export interface CheckOutcome {
  status: "up" | "down";
  causeSummary: string;
  statusCode: number;
  checkedAt: Date;
}

// Returns the action that took effect. The update only lands if nobody changed the monitor's state since it was
// read (paused, pinged, another check), so a stale result never flips the status or opens an incident. A ping
// keeps status and failures as they were (up, 0), so last_checked_at is what tells it apart.
export async function applyCheckOutcome(boss: PgBoss, monitor: Monitor, outcome: CheckOutcome): Promise<CheckAction | "stale"> {
  const next = nextState(monitor, outcome.status);
  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(monitors)
      .set({ status: next.status, consecutiveFailures: next.consecutiveFailures, lastCheckedAt: outcome.checkedAt })
      .where(
        and(
          eq(monitors.id, monitor.id),
          eq(monitors.status, monitor.status),
          eq(monitors.consecutiveFailures, monitor.consecutiveFailures),
          monitor.lastCheckedAt ? eq(monitors.lastCheckedAt, monitor.lastCheckedAt) : isNull(monitors.lastCheckedAt),
        ),
      )
      .returning({ id: monitors.id });

    if (!updated) {
      return { applied: false, incidentId: null };
    }

    if (next.action === "open_incident") {
      const causeSummary = outcome.causeSummary;
      const lastStatusCode = outcome.statusCode === 0 ? null : outcome.statusCode;

      return { applied: true, incidentId: await openIncident(tx, { monitorId: monitor.id, causeSummary, lastStatusCode }) };
    }

    return { applied: true, incidentId: next.action === "resolve_incident" ? await resolveOpenIncident(tx, monitor.id) : null };
  });
  const log = { monitorId: monitor.id, consecutiveFailures: next.consecutiveFailures, incidentId: result.incidentId };

  if (!result.applied) {
    logger.debug(log, "stale check outcome skipped: the monitor changed meanwhile");

    return "stale";
  }

  // incidentId is null when the incident was already open (e.g. resumed while down) or there was none to resolve.
  // shortcut: sonde_app and sonde_queue are separate databases, so a failed send here loses this alert.
  if (next.action === "open_incident" && result.incidentId) {
    logger.warn(log, "monitor down, incident opened");
    await sendJob(boss, "alert-dispatch", { kind: "incident_opened", incidentId: result.incidentId });
  }

  if (next.action === "resolve_incident" && result.incidentId) {
    logger.info(log, "monitor recovered, incident resolved");
    await sendJob(boss, "alert-dispatch", { kind: "incident_resolved", incidentId: result.incidentId });
  }

  return next.action;
}

// SSL expiry warning, once per threshold per certificate. Checks of one monitor never overlap
// (stately monitor-check queue), so no guard is needed on the update.
export async function checkSslExpiry(boss: PgBoss, monitor: Monitor, daysLeft: number) {
  if (!monitor.checkSsl || daysLeft < 0) {
    return;
  }

  const { alertAt, lastAlerted } = sslAlertDecision(monitor.sslAlertThresholdDays, monitor.sslAlertLastThresholdDays, daysLeft);

  if (lastAlerted === monitor.sslAlertLastThresholdDays) {
    return;
  }

  await db
    .update(monitors)
    .set({ sslAlertLastThresholdDays: lastAlerted, ...(alertAt === null ? {} : { sslAlertLastSentAt: new Date() }) })
    .where(eq(monitors.id, monitor.id));

  if (alertAt === null) {
    return;
  }

  logger.warn({ monitorId: monitor.id, daysLeft, thresholdDays: alertAt }, "certificate expiry warning");
  await sendJob(boss, "alert-dispatch", { kind: "ssl_expiry", monitorId: monitor.id, daysLeft });
}
