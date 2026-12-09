import { db, statusPages } from "@sonde/db";
import { statusPageInputSchema } from "@sonde/shared";
import { setStatusPageMonitors, toStatusPageColumns, withSlugConflict } from "~/lib/status-pages";
import { adminProcedure } from "../../procedures";

export const create = adminProcedure.input(statusPageInputSchema).handler(async ({ input }) => {
  const id = await withSlugConflict(
    db.transaction(async (tx) => {
      const [row] = await tx.insert(statusPages).values(toStatusPageColumns(input)).returning({ id: statusPages.id });

      if (row) {
        await setStatusPageMonitors(tx, row.id, input.monitors);
      }

      return row?.id;
    }),
  );

  return { id };
});
