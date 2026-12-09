import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { monitorInputSchema } from "@sonde/shared";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { assertGroup, setMonitorChannels, toMonitorColumns } from "~/lib/monitors";
import { adminProcedure } from "../../procedures";

export const update = adminProcedure
  .input(z.object({ id: z.uuid(), values: monitorInputSchema }))
  .handler(async ({ input }) => {
    const id = await db.transaction(async (tx) => {
      await assertGroup(tx, input.values.parentId);

      // The type is fixed at creation; a heartbeat token or probe target never switches meaning.
      const [row] = await tx
        .update(monitors)
        // A null next_check_at is due now, so an edited monitor is re-checked on the next dispatcher tick.
        .set({ ...toMonitorColumns(input.values), nextCheckAt: null })
        .where(and(eq(monitors.id, input.id), eq(monitors.type, input.values.type)))
        .returning({ id: monitors.id });

      if (row) {
        await setMonitorChannels(tx, row.id, input.values.type === "group" ? [] : input.values.channelIds);
      }

      return row?.id;
    });

    if (!id) {
      throw new ORPCError("NOT_FOUND");
    }

    return { id };
  });
