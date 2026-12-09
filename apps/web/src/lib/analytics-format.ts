// Display helpers for the analytics views. Client-safe.

export type BarStatus = "none" | "up" | "partial" | "down";

// Floored, so 99.996% never reads as 100.00%. The epsilon absorbs float error (0.29 * 10000 = 2899.99…).
export function formatUptime(ratio: number | null) {
  return ratio === null ? "—" : `${(Math.floor(ratio * 10_000 + 1e-6) / 100).toFixed(2)}%`;
}

export function formatMs(ms: number | null) {
  return ms === null ? "—" : `${String(Math.round(ms))} ms`;
}

export function barStatus({ total, down }: { total: number; down: number }): BarStatus {
  if (total === 0) {
    return "none";
  }

  if (down === 0) {
    return "up";
  }

  return down === total ? "down" : "partial";
}

// `start` is unix seconds. Daily buckets begin at 00:00 UTC, so they are labelled by their UTC date.
export function formatBucket(start: number, stepSeconds: number) {
  const date = new Date(start * 1000);

  return stepSeconds >= 86_400
    ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })
    : date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
