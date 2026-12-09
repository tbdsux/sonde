// Worker entrypoint: pg-boss schedules and consumers on sonde_queue.
import { clickhouse } from "@sonde/clickhouse";
import { db } from "@sonde/db";
import { createBoss, createQueues, workQueue } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";
import { dispatchAlert } from "./consumers/alert-dispatch";
import { cleanupExpiredSessions } from "./consumers/maintenance";
import { sweepHeartbeats } from "./consumers/heartbeat-sweep";
import { dispatchDueMonitors } from "./consumers/monitor-dispatch";
import { RETRY_DELAY_SECONDS, runMonitorCheck } from "./consumers/monitor-check";
import { env } from "./env";
import { startHealthServer } from "./healthz";

const CHECK_CONCURRENCY = 25;
const ALERT_CONCURRENCY = 5;

// LISTEN/NOTIFY wakes check workers as soon as a job lands, instead of 25 workers polling every 2s.
const boss = createBoss({ useListenNotify: true });

boss.on("error", (err) => {
  logger.error({ err }, "pg-boss error");
});

await boss.start();
await createQueues(boss);

// Every second, so 1s monitors run on time (pg-boss's default cron granularity is one minute).
await boss.schedule("monitor-dispatch", "* * * * * *", null, { precision: "second" });
await boss.schedule("heartbeat-sweep", "* * * * *");
await boss.schedule("maintenance-cleanup", "0 3 * * *");

await workQueue(boss, "monitor-dispatch", {}, () => dispatchDueMonitors(boss));
// NOTIFY fires when a job is inserted, not when a delayed retry becomes due, so the backstop poll decides when a
// retry runs: 5-10s after the failure (measured: 10s, as the workers poll in step).
await workQueue(
  boss,
  "monitor-check",
  { localConcurrency: CHECK_CONCURRENCY, notifyPollingIntervalSeconds: RETRY_DELAY_SECONDS },
  ({ monitorId }) => runMonitorCheck(boss, monitorId),
);
await workQueue(boss, "alert-dispatch", { localConcurrency: ALERT_CONCURRENCY }, (data) => dispatchAlert(boss, data));
await workQueue(boss, "heartbeat-sweep", {}, () => sweepHeartbeats(boss));
await workQueue(boss, "maintenance-cleanup", {}, cleanupExpiredSessions);

const healthServer = startHealthServer(boss, env.HEALTHZ_PORT);

logger.info({ healthzPort: env.HEALTHZ_PORT }, "worker started");

async function shutdown(signal: string) {
  logger.info({ signal }, "worker stopping");
  healthServer.close();
  // Docker's probe keeps a socket alive between checks; don't wait for it to idle out.
  healthServer.closeAllConnections();
  await boss.stop({ graceful: true, timeout: 30_000 });
  await Promise.all([db.$client.end(), clickhouse.close()]);
}

// Once, whichever signal comes first (SIGINT then SIGTERM must not close the pools twice).
let stopping: Promise<void> | undefined;

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopping ??= shutdown(signal).then(
      () => process.exit(0),
      (err: unknown) => {
        logger.error({ err }, "worker shutdown failed");
        process.exit(1);
      },
    );
  });
}
