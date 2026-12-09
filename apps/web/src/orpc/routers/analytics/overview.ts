import { NO_UPTIME } from "@sonde/clickhouse";
import { db, monitors } from "@sonde/db";
import { canManage } from "@sonde/shared";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { getUptimeWithGroups, selectWithMembers, toMonitorSummary, withGroupStatus } from "~/lib/monitors";
import { authedProcedure } from "../../procedures";

// Monitors (all, or the one asked for plus its members if it is a group) with their 24h/7d/30d/90d uptime and
// 24h average response time.
export const overview = authedProcedure
  .input(z.object({ monitorId: z.uuid().optional() }))
  .handler(async ({ input, context }) => {
    const rows = await (input.monitorId ? selectWithMembers([input.monitorId]) : db.select().from(monitors)).orderBy(
      desc(monitors.createdAt),
    );
    const stats = await getUptimeWithGroups(rows);
    const withToken = canManage(context.session.user.role);

    return withGroupStatus(rows).map((row) => ({ ...toMonitorSummary(row, withToken), ...(stats.get(row.id) ?? NO_UPTIME) }));
  });
