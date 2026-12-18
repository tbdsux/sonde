import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// Resuming goes back to pending with next_check_at cleared, so the next dispatcher tick checks it. A monitor (group) has
// no state of its own: it pauses all its resources, or resumes them all once every one is paused.
export const togglePause = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db
    .update(monitors)
    .set({
      status: sql`CASE WHEN ${monitors.status} = 'paused' THEN 'pending'::monitor_status ELSE 'paused'::monitor_status END`,
      nextCheckAt: null,
      consecutiveFailures: 0,
    })
    .where(and(eq(monitors.id, input.id), ne(monitors.type, "group")))
    .returning({ id: monitors.id, status: monitors.status });

  if (row) {
    return row;
  }

  return db.transaction(async (tx) => {
    const [group] = await tx
      .select({ id: monitors.id })
      .from(monitors)
      .where(and(eq(monitors.id, input.id), eq(monitors.type, "group")))
      .for("update");

    if (!group) {
      throw new ORPCError("NOT_FOUND");
    }

    const resources = await tx.select({ status: monitors.status }).from(monitors).where(eq(monitors.parentId, group.id));
    const status = resources.length > 0 && resources.every((resource) => resource.status === "paused") ? "pending" : "paused";

    await tx.update(monitors).set({ status, nextCheckAt: null, consecutiveFailures: 0 }).where(eq(monitors.parentId, group.id));

    return { id: group.id, status };
  });
});
