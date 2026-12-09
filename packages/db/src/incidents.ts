// Incident open/resolve, shared by the worker's incident engine and the web heartbeat route.
// Callers pass a transaction so the monitor's status change and the incident change commit together.
import { and, eq, ne, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { incidentEvents, incidents } from "./schema";

type Executor = PgDatabase<PgQueryResultHKT, Record<string, unknown>>;

// null when the monitor already has an unresolved incident (idx_incidents_one_open_per_monitor).
export async function openIncident(tx: Executor, input: { monitorId: string; causeSummary: string; lastStatusCode: number | null }) {
  const [incident] = await tx.insert(incidents).values(input).onConflictDoNothing().returning({ id: incidents.id });

  if (!incident) {
    return null;
  }

  await tx.insert(incidentEvents).values({ incidentId: incident.id, type: "opened", message: input.causeSummary });

  return incident.id;
}

// Resolves the open or acknowledged incident, if any. null when there was none.
export async function resolveOpenIncident(tx: Executor, monitorId: string) {
  const [incident] = await tx
    .update(incidents)
    .set({
      status: "resolved",
      resolvedAt: sql`now()`,
      durationSeconds: sql`greatest(0, round(extract(epoch from now() - ${incidents.startedAt})))::int`,
    })
    .where(and(eq(incidents.monitorId, monitorId), ne(incidents.status, "resolved")))
    .returning({ id: incidents.id, durationSeconds: incidents.durationSeconds });

  if (!incident) {
    return null;
  }

  await tx.insert(incidentEvents).values({
    incidentId: incident.id,
    type: "resolved",
    message: `Recovered after ${String(incident.durationSeconds ?? 0)}s`,
  });

  return incident.id;
}
