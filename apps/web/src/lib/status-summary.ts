// Headline of a public status page, from its monitors' current states. Client-safe.

export type OverallTone = "up" | "partial" | "down" | "none";

// Paused and not-yet-checked monitors say nothing about current health, so they don't count.
export function overallStatus(statuses: string[]): { tone: OverallTone; label: string } {
  const live = statuses.filter((status) => status === "up" || status === "down");
  const down = live.filter((status) => status === "down").length;

  if (live.length === 0) {
    return { tone: "none", label: "No status yet" };
  }

  if (down === 0) {
    return { tone: "up", label: "All systems operational" };
  }

  return down === live.length ? { tone: "down", label: "Major outage" } : { tone: "partial", label: "Partial outage" };
}
