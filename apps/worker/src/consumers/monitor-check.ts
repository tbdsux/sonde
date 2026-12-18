// Runs one HTTP/TCP check, hands the result to the incident engine, then writes it to ClickHouse.
import { insertMonitorChecks } from "@sonde/clickhouse";
import { db, monitors } from "@sonde/db";
import type { PgBoss } from "@sonde/queue";
import { sendJob } from "@sonde/queue";
import { decryptSecret } from "@sonde/shared/crypto";
import { logger } from "@sonde/shared/logger";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { env } from "../env";
import { applyCheckOutcome, checkSslExpiry } from "../incident-engine";
import { nextSslExpiresAt } from "../incident-state";
import { probeHttp } from "../probers/http";
import { probeTcp } from "../probers/tcp";

// Delay before a retry confirms a failure. The check workers poll at this pace too, so retries run 5-10s apart.
export const RETRY_DELAY_SECONDS = 5;

const headersSchema = z.record(z.string(), z.string());

type Monitor = typeof monitors.$inferSelect;

function probe(monitor: Monitor, targetUrl: string) {
  const options = { allowPrivate: env.ALLOW_PRIVATE_NETWORK_PROBES };

  if (monitor.type === "tcp") {
    return probeTcp({ target: targetUrl, timeoutMs: monitor.timeoutMs }, options);
  }

  return probeHttp(
    {
      url: targetUrl,
      method: monitor.method,
      headers: monitor.headersEncrypted ? headersSchema.parse(JSON.parse(decryptSecret(monitor.headersEncrypted))) : {},
      body: monitor.body,
      expectedStatusCodes: monitor.expectedStatusCodes,
      keyword: monitor.keyword,
      timeoutMs: monitor.timeoutMs,
    },
    options,
  );
}

export async function runMonitorCheck(boss: PgBoss, monitorId: string) {
  const [monitor] = await db.select().from(monitors).where(eq(monitors.id, monitorId));

  // Deleted or paused since the job was queued, or never probed (push monitors and groups).
  if (!monitor || monitor.status === "paused" || monitor.type === "heartbeat" || monitor.type === "group" || !monitor.targetUrl) {
    return;
  }

  const checkedAt = new Date();
  const result = await probe(monitor, monitor.targetUrl);

  const action = await applyCheckOutcome(boss, monitor, {
    status: result.status,
    causeSummary: result.errorMessage || result.errorCode,
    statusCode: result.statusCode,
    checkedAt,
  });

  // Non-blocking confirmation: queue a delayed re-check instead of sleeping in this worker slot. A check already
  // queued for this monitor (stately singleton) makes this a no-op, and that one confirms instead.
  if (action === "retry") {
    await sendJob(boss, "monitor-check", { monitorId }, { singletonKey: monitorId, startAfter: RETRY_DELAY_SECONDS });
  }

  // Paused, deleted or otherwise changed during the probe: the result no longer describes the monitor.
  if (action === "stale") {
    return;
  }

  await checkSslExpiry(boss, monitor, result.tlsExpiryDays);

  // For certificate badges. Written only when it changes, which for one certificate is once.
  const sslExpiresAt = nextSslExpiresAt(monitor.targetUrl, result.tlsExpiresAt, monitor.sslExpiresAt);

  if (sslExpiresAt?.getTime() !== monitor.sslExpiresAt?.getTime()) {
    await db.update(monitors).set({ sslExpiresAt }).where(eq(monitors.id, monitorId));
  }

  // Last, and best-effort: a slow or failing ClickHouse must not delay or stop status changes, incidents and alerts.
  try {
    await insertMonitorChecks([{ monitorId, checkedAt, checkType: monitor.type, ...result }]);
  } catch (err) {
    logger.error({ monitorId, err }, "check not recorded in ClickHouse");
  }

  const log = { monitorId, status: result.status, action, errorCode: result.errorCode, durationMs: result.responseTimeMs };

  if (result.status === "down") {
    logger.warn(log, "monitor check failed");

    return;
  }

  logger.debug(log, "monitor check passed");
}
