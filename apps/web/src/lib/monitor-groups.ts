// Monitors (group rows) are never probed: their status, uptime and health bars come from their resources. Pure, so
// client-safe.
import type { MonitorUptime, UptimeBar } from "@sonde/clickhouse";
import type { AnalyticsRange } from "@sonde/shared";

type Status = "pending" | "up" | "down" | "paused";

// Any member down puts the group down. Paused and pending members say nothing about health.
export function groupStatus(memberStatuses: Status[]): Status {
  if (memberStatuses.includes("down")) {
    return "down";
  }

  if (memberStatuses.includes("up")) {
    return "up";
  }

  return memberStatuses.length > 0 && memberStatuses.every((status) => status === "paused") ? "paused" : "pending";
}

// The certificate that runs out first speaks for the group.
export function earliestExpiry(dates: (Date | null)[]) {
  return dates.reduce<Date | null>((first, date) => (date !== null && (first === null || date < first) ? date : first), null);
}

function mean(values: (number | null)[]) {
  const present = values.filter((value) => value !== null);

  return present.length === 0 ? null : present.reduce((sum, value) => sum + value, 0) / present.length;
}

// Mean of the members' ratios, the same way the dashboard averages uptime across monitors.
export function averageUptime(members: MonitorUptime[]): MonitorUptime {
  const ratio = (range: AnalyticsRange) => mean(members.map((member) => member.uptime[range]));

  return {
    uptime: { "24h": ratio("24h"), "7d": ratio("7d"), "30d": ratio("30d"), "90d": ratio("90d") },
    avgResponseMs24h: mean(members.map((member) => member.avgResponseMs24h)),
  };
}

// Strips from one getUptimeBars call share the same buckets, so they add up index by index.
export function sumBars(strips: UptimeBar[][]): UptimeBar[] {
  const [first = [], ...rest] = strips;

  return first.map((bar, index) =>
    rest.reduce((sum, strip) => ({ ...sum, total: sum.total + (strip[index]?.total ?? 0), down: sum.down + (strip[index]?.down ?? 0) }), bar),
  );
}

export function memberCountLabel(count: number) {
  return `${String(count)} resource${count === 1 ? "" : "s"}`;
}

export function membersByGroup<T extends { parentId: string | null }>(monitors: T[]) {
  const groups = new Map<string, T[]>();

  for (const monitor of monitors) {
    if (monitor.parentId !== null) {
      groups.set(monitor.parentId, [...(groups.get(monitor.parentId) ?? []), monitor]);
    }
  }

  return groups;
}

// List order: each monitor, then its resources right after it.
export function nestMonitors<T extends { id: string; parentId: string | null }>(monitors: T[]) {
  const members = membersByGroup(monitors);

  return monitors
    .filter((monitor) => monitor.parentId === null)
    .flatMap((monitor) => [{ monitor, isMember: false }, ...(members.get(monitor.id) ?? []).map((member) => ({ monitor: member, isMember: true }))]);
}
