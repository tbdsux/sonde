import { ORPCError } from "@orpc/server";
import { db, notificationChannels } from "@sonde/db";
import { sendJob } from "@sonde/queue";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getBoss } from "~/lib/queue";
import { adminProcedure } from "../../procedures";

// "Send Test Alert": the worker delivers it like any alert (and logs the attempt), even to a disabled channel.
export const testChannel = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db.select({ id: notificationChannels.id }).from(notificationChannels).where(eq(notificationChannels.id, input.id));

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  const jobId = await sendJob(await getBoss(), "alert-dispatch", { kind: "test", channelId: row.id });

  return { jobId };
});
