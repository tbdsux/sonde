// Single dispatcher: claims due monitors, bumps their cursor, enqueues one check each.
import { db, monitors } from "@sonde/db";
import type { PgBoss } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";
import { and, asc, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";

const BATCH = 1000;

export async function dispatchDueMonitors(boss: PgBoss) {
  const due = db
    .select({ id: monitors.id })
    .from(monitors)
    .where(
      and(
        ne(monitors.status, "paused"),
        ne(monitors.type, "heartbeat"),
        ne(monitors.type, "group"),
        or(isNull(monitors.nextCheckAt), lte(monitors.nextCheckAt, sql`now()`)),
      ),
    )
    .orderBy(asc(monitors.nextCheckAt))
    .limit(BATCH)
    .for("update", { skipLocked: true });
  const interval = sql`make_interval(secs => ${monitors.intervalSeconds})`;
  // Step from the previous due time, not from now(): now() lands just after the next 1s tick and would slip
  // every check by up to a tick. After an outage (or when null) restart from now().
  const claimed = await db
    .update(monitors)
    .set({
      nextCheckAt: sql`CASE WHEN ${monitors.nextCheckAt} + ${interval} > now() THEN ${monitors.nextCheckAt} + ${interval} ELSE now() + ${interval} END`,
    })
    .where(inArray(monitors.id, due))
    .returning({ id: monitors.id });

  if (claimed.length === 0) {
    return;
  }

  // shortcut: sonde_app and sonde_queue are separate databases, so a failed insert here skips one interval for these monitors.
  await boss.insert(
    "monitor-check",
    claimed.map(({ id }) => ({ data: { monitorId: id }, singletonKey: id })),
  );
  logger.debug({ count: claimed.length }, "dispatched monitor checks");
}
