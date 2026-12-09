import { db, notificationChannels } from "@sonde/db";
import { channelInputSchema } from "@sonde/shared";
import { toChannelColumns } from "~/lib/channels";
import { adminProcedure } from "../../procedures";

export const createChannel = adminProcedure.input(channelInputSchema).handler(async ({ input }) => {
  const [row] = await db.insert(notificationChannels).values(toChannelColumns(input)).returning({ id: notificationChannels.id });

  return { id: row?.id };
});
