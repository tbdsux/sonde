import { ORPCError } from "@orpc/server";
import { db, incidentEvents, incidents, monitors, users } from "@sonde/db";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { monitorLabel, parentMonitors } from "~/lib/monitors";
import { authedProcedure } from "../../procedures";

// One incident with its timeline (incident_events), oldest event first.
export const get = authedProcedure.input(z.object({ id: z.uuid() })).handler(async ({ input }) => {
  const [incident] = await db
    .select({
      id: incidents.id,
      monitorId: incidents.monitorId,
      monitorName: monitorLabel,
      status: incidents.status,
      startedAt: incidents.startedAt,
      resolvedAt: incidents.resolvedAt,
      durationSeconds: incidents.durationSeconds,
      causeSummary: incidents.causeSummary,
      lastStatusCode: incidents.lastStatusCode,
      acknowledgedBy: users.name,
    })
    .from(incidents)
    .innerJoin(monitors, eq(monitors.id, incidents.monitorId))
    .leftJoin(parentMonitors, eq(parentMonitors.id, monitors.parentId))
    .leftJoin(users, eq(users.id, incidents.acknowledgedBy))
    .where(eq(incidents.id, input.id));

  if (!incident) {
    throw new ORPCError("NOT_FOUND");
  }

  const events = await db
    .select({ id: incidentEvents.id, type: incidentEvents.type, message: incidentEvents.message, createdAt: incidentEvents.createdAt })
    .from(incidentEvents)
    .where(eq(incidentEvents.incidentId, incident.id))
    .orderBy(asc(incidentEvents.createdAt), asc(incidentEvents.id));

  return { ...incident, events };
});
