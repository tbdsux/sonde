import { ORPCError } from "@orpc/server";
import { db, monitorNotificationChannels, monitors } from "@sonde/db";
import { canManage } from "@sonde/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { toMonitorDetail } from "~/lib/monitors";
import { authedProcedure } from "../../procedures";

export const get = authedProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input, context }) => {
  const [row] = await db.select().from(monitors).where(eq(monitors.id, input.id));

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  const links = await db
    .select({ channelId: monitorNotificationChannels.channelId })
    .from(monitorNotificationChannels)
    .where(eq(monitorNotificationChannels.monitorId, row.id));

  return toMonitorDetail(row, {
    withHeaders: canManage(context.session.user.role),
    channelIds: links.map(({ channelId }) => channelId),
  });
});
