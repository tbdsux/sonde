import { db, incidents, monitors } from "@sonde/db";
import { desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { authedProcedure } from "../../procedures";

// shortcut: newest 100 only, no paging; add a cursor once incident history outgrows that.
const LIMIT = 100;

export const list = authedProcedure.input(z.object({ monitorId: z.uuid().optional() })).handler(({ input }) =>
  db
    .select({
      id: incidents.id,
      monitorId: incidents.monitorId,
      monitorName: monitors.name,
      status: incidents.status,
      startedAt: incidents.startedAt,
      resolvedAt: incidents.resolvedAt,
      durationSeconds: incidents.durationSeconds,
      causeSummary: incidents.causeSummary,
    })
    .from(incidents)
    .innerJoin(monitors, eq(monitors.id, incidents.monitorId))
    // A group has no incidents of its own: its members' are its history.
    .where(input.monitorId ? or(eq(incidents.monitorId, input.monitorId), eq(monitors.parentId, input.monitorId)) : undefined)
    .orderBy(desc(incidents.startedAt))
    .limit(LIMIT),
);
