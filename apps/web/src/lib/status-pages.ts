// Status pages: admin writes and the public view. Server-only.
import { ORPCError } from "@orpc/server";
import { NO_UPTIME } from "@sonde/clickhouse";
import type { MonitorUptime, UptimeBar } from "@sonde/clickhouse";
import { db, incidents, statusPageMonitors, statusPages } from "@sonde/db";
import type { AnalyticsRange, StatusPageInput } from "@sonde/shared";
import { RANGE_SPECS } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { and, asc, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { getUptimeBarsWithGroups, getUptimeWithGroups, selectWithMembers, withGroupStatus } from "./monitors";

const INCIDENT_LIMIT = 50;

// Uptime and bars are optional on a status page: without ClickHouse it still shows live status and incidents.
function withoutAnalytics<T>(fallback: T) {
  return (err: unknown) => {
    logger.error({ err }, "status page analytics unavailable");

    return fallback;
  };
}

export function toStatusPageColumns(input: StatusPageInput) {
  return { slug: input.slug, title: input.title, description: input.description, isPublished: input.isPublished };
}

// Replaces a page's monitors, inside the caller's transaction. Array order is display order.
export async function setStatusPageMonitors(
  tx: Pick<typeof db, "delete" | "insert">,
  statusPageId: string,
  pageMonitors: StatusPageInput["monitors"],
) {
  await tx.delete(statusPageMonitors).where(eq(statusPageMonitors.statusPageId, statusPageId));

  if (pageMonitors.length > 0) {
    await tx
      .insert(statusPageMonitors)
      .values(pageMonitors.map(({ monitorId, displayName }, sortOrder) => ({ statusPageId, monitorId, displayName, sortOrder })));
  }
}

// A taken slug (Postgres unique_violation, wrapped by Drizzle in `cause`) becomes an error the form can show.
export async function withSlugConflict<T>(write: Promise<T>) {
  try {
    return await write;
  } catch (error) {
    const cause = error instanceof Error && error.cause ? error.cause : error;

    if (typeof cause === "object" && cause !== null && "code" in cause && cause.code === "23505") {
      throw new ORPCError("CONFLICT", { message: "Another status page already uses this address" });
    }

    throw error;
  }
}

// Everything a public visitor sees. Only public names, status, uptime and incident times: never targets,
// internal monitor names or check errors. A group is one component: its members stay hidden, their health and
// incidents show under the group's public name. Null when there is no such page, or it is a draft and drafts are hidden.
export async function getPublicStatusPage(slug: string, range: AnalyticsRange, includeDrafts: boolean) {
  const [page] = await db.select().from(statusPages).where(eq(statusPages.slug, slug));

  if (!page || (!page.isPublished && !includeDrafts)) {
    return null;
  }

  const rows = await db
    .select({ monitorId: statusPageMonitors.monitorId, name: statusPageMonitors.displayName })
    .from(statusPageMonitors)
    .where(eq(statusPageMonitors.statusPageId, page.id))
    .orderBy(asc(statusPageMonitors.sortOrder));

  const components = await getStatusPageComponents(rows, range);

  return { title: page.title, description: page.description, isPublished: page.isPublished, ...components };
}

// A page's components in the given order, with their health, uptime, bars and incidents, each under its `name`.
export async function getStatusPageComponents(rows: { monitorId: string; name: string }[], range: AnalyticsRange) {
  const ids = rows.map((row) => row.monitorId);
  const monitorRows = await selectWithMembers(ids);
  const statusById = new Map(withGroupStatus(monitorRows).map((row) => [row.id, row.status]));
  const pageNames = new Map(rows.map((row) => [row.monitorId, row.name]));
  // Members' incidents show under their group's page name, unless the member is listed itself.
  const nameById = new Map([
    ...monitorRows.flatMap((row) => {
      const groupName = row.parentId === null ? undefined : pageNames.get(row.parentId);

      return groupName === undefined ? [] : [[row.id, groupName] as const];
    }),
    ...pageNames,
  ]);
  const since = new Date(Date.now() - RANGE_SPECS["90d"].seconds * 1000);
  // getUptime and inArray handle no ids; the bars query needs at least one.
  const [uptime, bars, incidentRows] = await Promise.all([
    getUptimeWithGroups(monitorRows).catch(withoutAnalytics(new Map<string, MonitorUptime>())),
    (ids.length > 0 ? getUptimeBarsWithGroups(ids, range) : Promise.resolve<Record<string, UptimeBar[]>>({})).catch(
      withoutAnalytics<Record<string, UptimeBar[]>>({}),
    ),
    db
      .select({
        monitorId: incidents.monitorId,
        startedAt: incidents.startedAt,
        resolvedAt: incidents.resolvedAt,
        durationSeconds: incidents.durationSeconds,
      })
      .from(incidents)
      // Ongoing incidents first and whatever their age, so the cap never hides an outage that is still on.
      .where(and(inArray(incidents.monitorId, [...nameById.keys()]), or(isNull(incidents.resolvedAt), gte(incidents.startedAt, since))))
      .orderBy(desc(isNull(incidents.resolvedAt)), desc(incidents.startedAt))
      .limit(INCIDENT_LIMIT),
  ]);

  return {
    monitors: rows.map((row) => ({
      name: row.name,
      status: statusById.get(row.monitorId) ?? "pending",
      uptime: (uptime.get(row.monitorId) ?? NO_UPTIME).uptime,
      bars: bars[row.monitorId] ?? [],
    })),
    incidents: incidentRows.map(({ monitorId, ...incident }) => ({ ...incident, monitorName: nameById.get(monitorId) ?? "" })),
  };
}
