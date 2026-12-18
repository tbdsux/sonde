import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// Turns a monitor's public badges (/api/badge/<id>/*) on or off. Off, embedded badges show "not found".
export const setBadge = adminProcedure
  .input(z.object({ id: z.uuid(), enabled: z.boolean() }))
  .handler(async ({ input }) => {
    const [row] = await db
      .update(monitors)
      .set({ badgeEnabled: input.enabled })
      .where(eq(monitors.id, input.id))
      .returning({ id: monitors.id, badgeEnabled: monitors.badgeEnabled });

    if (!row) {
      throw new ORPCError("NOT_FOUND");
    }

    return row;
  });
