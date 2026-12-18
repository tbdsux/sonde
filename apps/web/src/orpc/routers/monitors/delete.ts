import { ORPCError } from "@orpc/server";
import { db, monitors } from "@sonde/db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// A monitor's resources and every incident cascade; ClickHouse rows age out with the table TTL.
export const remove = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [row] = await db.delete(monitors).where(eq(monitors.id, input.id)).returning({ id: monitors.id });

  if (!row) {
    throw new ORPCError("NOT_FOUND");
  }

  return { id: row.id };
});
