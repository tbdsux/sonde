// Server-only: the dashboard only sends jobs; the worker supervises, schedules and consumes them.
import { createBoss, createQueues } from "@sonde/queue";
import type { PgBoss } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";

let started: Promise<PgBoss> | undefined;

export function getBoss() {
  started ??= (async () => {
    const boss = createBoss({ supervise: false, schedule: false });

    boss.on("error", (err) => {
      logger.error({ err }, "pg-boss error");
    });
    await boss.start();
    await createQueues(boss);

    return boss;
  })().catch((error: unknown) => {
    started = undefined;
    throw error;
  });

  return started;
}
