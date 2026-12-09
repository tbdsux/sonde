import { ORPCError } from "@orpc/server";
import { db, notificationChannels } from "@sonde/db";
import { channelInputSchema } from "@sonde/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { toChannelColumns } from "~/lib/channels";
import { adminProcedure } from "../../procedures";

export const updateChannel = adminProcedure
  .input(z.object({ id: z.uuid(), values: channelInputSchema }))
  .handler(async ({ input }) => {
    const [row] = await db
      .update(notificationChannels)
      .set(toChannelColumns(input.values))
      .where(eq(notificationChannels.id, input.id))
      .returning({ id: notificationChannels.id });

    if (!row) {
      throw new ORPCError("NOT_FOUND");
    }

    return { id: row.id };
  });
