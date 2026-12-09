import { ORPCError } from "@orpc/server";
import { db, incidentEvents, incidents } from "@sonde/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { adminProcedure } from "../../procedures";

// Only an open incident can be acknowledged; it stays unresolved until the monitor recovers.
export const acknowledge = adminProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input, context }) => {
  const { user } = context.session;
  const row = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(incidents)
      .set({ status: "acknowledged", acknowledgedBy: user.id })
      .where(and(eq(incidents.id, input.id), eq(incidents.status, "open")))
      .returning({ id: incidents.id });

    if (updated) {
      await tx.insert(incidentEvents).values({ incidentId: updated.id, type: "acknowledged", message: `Acknowledged by ${user.name}` });
    }

    return updated;
  });

  if (!row) {
    throw new ORPCError("CONFLICT", { message: "This incident is not open any more" });
  }

  return { id: row.id };
});
