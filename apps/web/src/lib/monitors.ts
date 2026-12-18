// Maps between monitor form input, monitors rows and the DTOs the monitor procedures return.
import { randomBytes } from "node:crypto";
import { ORPCError } from "@orpc/server";
import { NO_UPTIME, getUptime, getUptimeBars } from "@sonde/clickhouse";
import { db, monitorNotificationChannels, monitors } from "@sonde/db";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AnalyticsRange, MonitorInput } from "@sonde/shared";
import { parseHeaderLines, parseThresholdDays } from "@sonde/shared";
import { decryptSecret, encryptSecret } from "@sonde/shared/crypto";
import { env } from "./env";
import { averageUptime, earliestExpiry, groupStatus, membersByGroup, sumBars } from "./monitor-groups";

type MonitorRow = typeof monitors.$inferSelect;

// "Shop › API": a resource's name alone is ambiguous across monitors. Left-join `parentMonitors` on monitors.parent_id.
export const parentMonitors = alias(monitors, "parent");
export const monitorLabel = sql<string>`coalesce(${parentMonitors.name} || ' › ' || ${monitors.name}, ${monitors.name})`;

export function newHeartbeatToken() {
  return randomBytes(24).toString("base64url");
}

// Columns from form input. Fields that don't apply to the type are cleared.
export function toMonitorColumns(input: MonitorInput) {
  const isHttp = input.type === "http";
  const headers = parseHeaderLines(input.headers);
  const sslAlertThresholdDays = isHttp ? parseThresholdDays(input.sslAlertThresholdDays) : [];

  return {
    name: input.name,
    targetUrl: isHttp || input.type === "tcp" ? input.targetUrl : null,
    method: isHttp ? input.method : "GET",
    headersEncrypted: isHttp && Object.keys(headers).length > 0 ? encryptSecret(JSON.stringify(headers)) : null,
    body: isHttp && input.body !== "" ? input.body : null,
    expectedStatusCodes: isHttp ? input.expectedStatusCodes : "200-299",
    keyword: isHttp && input.keyword !== "" ? input.keyword : null,
    intervalSeconds: input.intervalSeconds,
    timeoutMs: input.timeoutMs,
    tags: [...new Set(input.tags)],
    retryCount: input.retryCount,
    // No thresholds means no SSL expiry alerts; plain-http checks never report a certificate anyway.
    checkSsl: sslAlertThresholdDays.length > 0,
    sslAlertThresholdDays,
    parentId: input.type === "group" ? null : input.parentId,
  };
}

// The ping URL holds the heartbeat token, which marks the monitor up and resolves incidents: admins only.
export function toMonitorSummary(row: MonitorRow, withToken: boolean) {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    targetUrl: row.targetUrl,
    status: row.status,
    intervalSeconds: row.intervalSeconds,
    tags: row.tags,
    lastCheckedAt: row.lastCheckedAt,
    lastHeartbeatAt: row.lastHeartbeatAt,
    heartbeatUrl: withToken && row.heartbeatToken ? new URL(`/api/heartbeat/${row.heartbeatToken}`, env.APP_URL).href : null,
    // Badges are public once turned on, so viewers get the base URL too. Null while they are off.
    badgeUrl: row.badgeEnabled ? new URL(`/api/badge/${row.id}`, env.APP_URL).href : null,
    sslExpiresAt: row.sslExpiresAt,
    parentId: row.parentId,
  };
}

// Header values (and the ping URL) are secrets: only admins, who can edit them, get them back.
export function toMonitorDetail(row: MonitorRow, { withHeaders, channelIds }: { withHeaders: boolean; channelIds: string[] }) {
  const headers = withHeaders && row.headersEncrypted ? (JSON.parse(decryptSecret(row.headersEncrypted)) as Record<string, string>) : {};

  const values: MonitorInput = {
    name: row.name,
    type: row.type,
    targetUrl: row.targetUrl ?? "",
    // Written through monitorInputSchema, so always one of HTTP_METHODS.
    method: row.method as MonitorInput["method"],
    headers: Object.entries(headers)
      .map(([name, value]) => `${name}: ${value}`)
      .join("\n"),
    body: row.body ?? "",
    expectedStatusCodes: row.expectedStatusCodes,
    keyword: row.keyword ?? "",
    intervalSeconds: row.intervalSeconds,
    timeoutMs: row.timeoutMs,
    tags: row.tags,
    retryCount: row.retryCount,
    sslAlertThresholdDays: row.sslAlertThresholdDays.join(", "),
    channelIds,
    parentId: row.parentId,
  };

  return { ...toMonitorSummary(row, withHeaders), values };
}

// Replaces a monitor's alert channels, inside the caller's transaction.
export async function setMonitorChannels(tx: Pick<typeof db, "delete" | "insert">, monitorId: string, channelIds: string[]) {
  await tx.delete(monitorNotificationChannels).where(eq(monitorNotificationChannels.monitorId, monitorId));

  if (channelIds.length > 0) {
    await tx.insert(monitorNotificationChannels).values([...new Set(channelIds)].map((channelId) => ({ monitorId, channelId })));
  }
}

// A resource may only be added to an existing monitor (a group row, never another resource).
export async function assertGroup(tx: Pick<typeof db, "select">, parentId: string | null) {
  if (parentId === null) {
    return;
  }

  const [group] = await tx
    .select({ id: monitors.id })
    .from(monitors)
    .where(and(eq(monitors.id, parentId), eq(monitors.type, "group")));

  if (!group) {
    throw new ORPCError("BAD_REQUEST", { message: "That monitor no longer exists" });
  }
}

// A group's stored status and certificate date mean nothing: they come from its members, which must be among `rows`.
export function withGroupStatus(rows: MonitorRow[]) {
  const members = membersByGroup(rows);

  return rows.map((row) => {
    if (row.type !== "group") {
      return row;
    }

    const resources = members.get(row.id) ?? [];

    return {
      ...row,
      status: groupStatus(resources.map((member) => member.status)),
      sslExpiresAt: earliestExpiry(resources.map((member) => member.sslExpiresAt)),
    };
  });
}

// Uptime per row id; a group averages its members, which must be among `rows`.
export async function getUptimeWithGroups(rows: MonitorRow[]) {
  const stats = await getUptime(rows.filter((row) => row.type !== "group").map((row) => row.id));
  const members = membersByGroup(rows);

  return new Map(
    rows.map((row) => [
      row.id,
      row.type === "group"
        ? averageUptime((members.get(row.id) ?? []).map((member) => stats.get(member.id) ?? NO_UPTIME))
        : (stats.get(row.id) ?? NO_UPTIME),
    ]),
  );
}

// Health strips keyed by id, for monitors and groups alike; a group's strip sums its members'.
export async function getUptimeBarsWithGroups(ids: string[], range: AnalyticsRange) {
  const memberRows = await db
    .select({ id: monitors.id, parentId: monitors.parentId })
    .from(monitors)
    .where(inArray(monitors.parentId, ids));
  const members = membersByGroup(memberRows);
  const bars = await getUptimeBars([...new Set([...ids, ...memberRows.map((row) => row.id)])], range);

  return Object.fromEntries(
    ids.map((id) => {
      const group = members.get(id);

      return [id, group ? sumBars(group.map((member) => bars[member.id] ?? [])) : (bars[id] ?? [])];
    }),
  );
}

// The rows asked for, plus every member of the groups among them.
export function selectWithMembers(ids: string[]) {
  return db
    .select()
    .from(monitors)
    .where(or(inArray(monitors.id, ids), inArray(monitors.parentId, ids)));
}
