import { getFleetStats } from "@sonde/clickhouse";
import { db, monitors } from "@sonde/db";
import { ANALYTICS_RANGES } from "@sonde/shared";
import { z } from "zod";
import { selectWithMembers } from "~/lib/monitors";
import { authedProcedure } from "../../procedures";

// Check numbers for every monitor, or for one: a monitor, or a group's members.
// shortcut: one ClickHouse id list for every monitor, fine for a personal instance; page or pre-aggregate past a few thousand.
export const dashboard = authedProcedure
  .input(z.object({ range: z.enum(ANALYTICS_RANGES), monitorId: z.uuid().optional() }))
  .handler(async ({ input }) => {
    const scoped = await (input.monitorId ? selectWithMembers([input.monitorId]) : db.select().from(monitors));
    // Groups have no checks of their own; heartbeat pings carry no response time.
    const rows = scoped.filter((row) => row.type !== "group");
    const probed = rows.filter((row) => row.type !== "heartbeat");
    const stats = await getFleetStats(
      rows.map((row) => row.id),
      probed.map((row) => row.id),
      input.range,
    );
    const statsById = new Map(stats.monitors.map((monitor) => [monitor.monitorId, monitor]));

    return {
      series: stats.series,
      totals: stats.totals,
      // Slowest first, monitors without a successful check left out.
      responseByMonitor: probed
        .flatMap((row) => {
          const avgMs = statsById.get(row.id)?.avgMs ?? null;

          return avgMs === null ? [] : [{ id: row.id, name: row.name, avgMs }];
        })
        .sort((a, b) => b.avgMs - a.avgMs),
      failures: stats.failures,
    };
  });
