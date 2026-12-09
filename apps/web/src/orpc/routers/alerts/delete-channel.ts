import { ORPCError } from "@orpc/server";
import { db, notificationChannels } from "@sonde/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// Monitor links cascade.
export const deleteChannel = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db.delete(notificationChannels).where(eq(notificationChannels.id, input.id)).returning({ id: notificationChannels.id });

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  return { id: row.id };
});
