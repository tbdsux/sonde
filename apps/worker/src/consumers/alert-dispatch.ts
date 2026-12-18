// Delivers alerts: fans each event out to one job per linked channel, then sends it with backoff.
import { db, incidentEvents, incidents, monitorNotificationChannels, monitors, notificationChannels } from "@sonde/db";
import type { JobData, PgBoss } from "@sonde/queue";
import { sendJob } from "@sonde/queue";
import { decryptSecret } from "@sonde/shared/crypto";
import { logger } from "@sonde/shared/logger";
import { and, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { sendAlert } from "../alerter";
import { retryDelaySeconds } from "../alerter/delivery";
import type { AlertMessage } from "../alerter/message";
import { incidentMessage, sslExpiryMessage, testMessage } from "../alerter/message";
import { env } from "../env";

type AlertJob = JobData<"alert-dispatch">;

// A resource's monitor, whose name goes in the alert title.
const parents = alias(monitors, "parent");

async function monitorIdOf(data: AlertJob) {
  if (data.kind === "test") {
    return undefined;
  }

  if (data.kind === "ssl_expiry") {
    return data.monitorId;
  }

  const [incident] = await db.select({ monitorId: incidents.monitorId }).from(incidents).where(eq(incidents.id, data.incidentId));

  return incident?.monitorId;
}

async function fanOut(boss: PgBoss, data: AlertJob) {
  const monitorId = await monitorIdOf(data);
  // A resource alerts its monitor's channels; the coalesce keeps a parentless row (none since 0006) alerting its own.
  const channels = monitorId
    ? await db
        .select({ id: notificationChannels.id })
        .from(monitors)
        .innerJoin(monitorNotificationChannels, eq(monitorNotificationChannels.monitorId, sql`coalesce(${monitors.parentId}, ${monitors.id})`))
        .innerJoin(notificationChannels, eq(notificationChannels.id, monitorNotificationChannels.channelId))
        .where(and(eq(monitors.id, monitorId), eq(notificationChannels.isEnabled, true)))
    : [];

  if (channels.length === 0) {
    logger.debug({ kind: data.kind, monitorId }, "no enabled channels linked, alert dropped");

    return;
  }

  await boss.insert(
    "alert-dispatch",
    channels.map(({ id }) => ({ data: { ...data, channelId: id } })),
  );
}

async function loadMessage(data: AlertJob, channelName: string): Promise<AlertMessage | null> {
  if (data.kind === "test") {
    return testMessage(channelName);
  }

  if (data.kind === "ssl_expiry") {
    const [row] = await db
      .select({ monitor: monitors, parentName: parents.name })
      .from(monitors)
      .leftJoin(parents, eq(parents.id, monitors.parentId))
      .where(eq(monitors.id, data.monitorId));

    return row ? sslExpiryMessage(row.monitor, row.parentName, data.daysLeft) : null;
  }

  const [row] = await db
    .select({ incident: incidents, monitor: monitors, parentName: parents.name })
    .from(incidents)
    .innerJoin(monitors, eq(monitors.id, incidents.monitorId))
    .leftJoin(parents, eq(parents.id, monitors.parentId))
    .where(eq(incidents.id, data.incidentId));

  return row ? incidentMessage(data.kind, row.incident, row.monitor, row.parentName) : null;
}

// false when there is nothing to send any more: the channel, monitor or incident was deleted, or the channel disabled.
async function deliver(data: AlertJob, channelId: string) {
  const [channel] = await db.select().from(notificationChannels).where(eq(notificationChannels.id, channelId));

  if (!channel || (!channel.isEnabled && data.kind !== "test")) {
    return false;
  }

  const message = await loadMessage(data, channel.name);

  if (!message) {
    return false;
  }

  await sendAlert(channel.type, JSON.parse(decryptSecret(channel.configEncrypted)), message, {
    allowPrivate: env.ALLOW_PRIVATE_NETWORK_PROBES,
  });

  // The alert is out: a failed log entry (DB error, incident deleted meanwhile) must not send it again.
  if (message.incidentId) {
    await db
      .insert(incidentEvents)
      .values({
        incidentId: message.incidentId,
        type: "alert_sent",
        message: `${message.event === "incident_opened" ? "Down" : "Recovery"} alert sent to ${channel.name} (${channel.type})`,
        metadataJson: { channelId },
      })
      .catch((err: unknown) => {
        logger.warn({ channelId, incidentId: message.incidentId, err }, "alert sent but not logged on the incident");
      });
  }

  return true;
}

export async function dispatchAlert(boss: PgBoss, data: AlertJob) {
  // Test alerts always name their channel; events from the engine don't until they are fanned out.
  if (data.channelId === undefined) {
    await fanOut(boss, data);

    return;
  }

  const channelId = data.channelId;
  const attempt = data.attempt ?? 1;
  const log = { kind: data.kind, channelId, attempt };

  try {
    const sent = await deliver(data, channelId);

    logger.info(log, sent ? "alert delivered" : "alert skipped: channel, monitor or incident gone or disabled");
  } catch (error) {
    // Only the message: errors from a channel never carry its config, and must not be logged with one.
    const err = error instanceof Error ? error.message : String(error);
    const delay = retryDelaySeconds(attempt, error);

    if (delay === null) {
      logger.error({ ...log, err }, "alert delivery failed, giving up");

      return;
    }

    logger.warn({ ...log, err, retryInSeconds: delay }, "alert delivery failed, retrying");
    await sendJob(boss, "alert-dispatch", { ...data, channelId, attempt: attempt + 1 }, { startAfter: delay });
  }
}
