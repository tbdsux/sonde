import { ORPCError } from "@orpc/server";
import { db, notificationChannels } from "@sonde/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { toChannelDetail } from "~/lib/channels";
import { adminProcedure } from "../../procedures";

// Admin-only: returns the decrypted config for the edit form.
export const getChannel = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db.select().from(notificationChannels).where(eq(notificationChannels.id, input.id));

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  return toChannelDetail(row);
});
