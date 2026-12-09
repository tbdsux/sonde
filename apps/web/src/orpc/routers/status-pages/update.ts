import { ORPCError } from "@orpc/server";
import { db, statusPages } from "@sonde/db";
import { statusPageInputSchema } from "@sonde/shared";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { setStatusPageMonitors, toStatusPageColumns, withSlugConflict } from "~/lib/status-pages";
import { adminProcedure } from "../../procedures";

export const update = adminProcedure
  .input(z.object({ id: z.uuid(), values: statusPageInputSchema }))
  .handler(async ({ input }) => {
    const id = await withSlugConflict(
      db.transaction(async (tx) => {
        const [row] = await tx
          .update(statusPages)
          .set(toStatusPageColumns(input.values))
          .where(eq(statusPages.id, input.id))
          .returning({ id: statusPages.id });

        if (row) {
          await setStatusPageMonitors(tx, row.id, input.values.monitors);
        }

        return row?.id;
      }),
    );

    if (!id) {
      throw new ORPCError("NOT_FOUND");
    }

    return { id };
  });
