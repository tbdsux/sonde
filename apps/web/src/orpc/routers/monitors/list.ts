import { db, monitors } from "@sonde/db";
import { canManage } from "@sonde/shared";
import { desc } from "drizzle-orm";
import { toMonitorSummary, withGroupStatus } from "~/lib/monitors";
import { authedProcedure } from "../../procedures";

// shortcut: no pagination, fine for a personal instance; page it if lists reach the thousands.
export const list = authedProcedure.handler(async ({ context }) => {
  const rows = await db.select().from(monitors).orderBy(desc(monitors.createdAt));
  const withToken = canManage(context.session.user.role);

  return withGroupStatus(rows).map((row) => toMonitorSummary(row, withToken));
});
