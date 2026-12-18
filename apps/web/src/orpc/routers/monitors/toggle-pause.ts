import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// A monitor (group) has no state of its own to pause: pause its resources. Resuming goes back to pending with next_check_at cleared, so the next dispatcher tick checks it.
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

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  return row;
});
