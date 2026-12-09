import { db, notificationChannels } from "@sonde/db";
import { asc } from "drizzle-orm";
import { toChannelSummary } from "~/lib/channels";
import { authedProcedure } from "../../procedures";

export const listChannels = authedProcedure.handler(async () => {
  const rows = await db.select().from(notificationChannels).orderBy(asc(notificationChannels.name));

  return rows.map(toChannelSummary);
});
