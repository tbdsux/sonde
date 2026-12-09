import { ORPCError } from "@orpc/server";
import { db, statusPages } from "@sonde/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// Only the page and its monitor list go; the monitors themselves stay.
export const remove = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db.delete(statusPages).where(eq(statusPages.id, input.id)).returning({ id: statusPages.id });

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  return { id: row.id };
});
