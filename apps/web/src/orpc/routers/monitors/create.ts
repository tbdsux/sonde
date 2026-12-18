import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { monitorInputSchema } from "@sonde/shared";
import { assertGroup, newHeartbeatToken, setMonitorChannels, toMonitorColumns } from "~/lib/monitors";
import { adminProcedure } from "../../procedures";

export const create = adminProcedure.input(monitorInputSchema).handler(async ({ input, context }) => {
  const isHeartbeat = input.type === "heartbeat";
  // Monitors (groups) are never probed, and heartbeats wait for pings: neither is scheduled.
  const isScheduled = input.type === "http" || input.type === "tcp";
  // Startup jitter so monitors created together don't check in the same dispatcher tick.
  const jitterMs = Math.random() * Math.min(input.intervalSeconds, 30) * 1000;
  const id = await db.transaction(async (tx) => {
    await assertGroup(tx, input.parentId);

    const [row] = await tx
      .insert(monitors)
      .values({
        ...toMonitorColumns(input),
        type: input.type,
        heartbeatToken: isHeartbeat ? newHeartbeatToken() : null,
        nextCheckAt: isScheduled ? new Date(Date.now() + jitterMs) : null,
        createdBy: context.session.user.id,
      })
      .returning({ id: monitors.id });

    // INSERT … RETURNING always yields the row; this only narrows the type.
    if (!row) {
      throw new ORPCError("INTERNAL_SERVER_ERROR");
    }

    // Channels belong to the monitor; its resources alert them.
    await setMonitorChannels(tx, row.id, input.type === "group" ? input.channelIds : []);

    return row.id;
  });

  return { id };
});
