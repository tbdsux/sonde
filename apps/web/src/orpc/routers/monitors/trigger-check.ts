import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { sendJob } from "@sonde/queue";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getBoss } from "~/lib/queue";
import { adminProcedure } from "../../procedures";

// "Check now": one monitor-check job, deduplicated per monitor by the queue's stately policy.
export const triggerCheck = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db
    .select({ type: monitors.type, status: monitors.status })
    .from(monitors)
    .where(eq(monitors.id, input.id));

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  if (row.type === "heartbeat" || row.type === "group" || row.status === "paused") {
    throw new ORPCError("BAD_REQUEST", { message: "Only active HTTP and TCP monitors can be checked on demand" });
  }

  const jobId = await sendJob(await getBoss(), "monitor-check", { monitorId: input.id }, { singletonKey: input.id });

  // null: a check for this monitor is already queued.
  return { queued: jobId !== null };
});
