// Time bucketing for the analytics queries. Pure, so it is unit-tested without ClickHouse.

// Unix-second starts of the `seconds / step` buckets that end with the one holding `nowSeconds`, oldest first.
// Buckets are aligned to the epoch (as ClickHouse's intDiv(ts, step) * step), so daily buckets start at 00:00 UTC.
export function bucketStarts(nowSeconds: number, seconds: number, step: number) {
  const last = Math.floor(nowSeconds / step) * step;
  const count = Math.floor(seconds / step);

  return Array.from({ length: count }, (_, index) => last - (count - 1 - index) * step);
}

// One item per bucket start, in order: the row for that start, or `empty(start)` when the bucket had no data.
export function fillBuckets<T extends { start: number }>(starts: number[], rows: T[], empty: (start: number) => T) {
  const byStart = new Map(rows.map((row) => [row.start, row]));

  return starts.map((start) => byStart.get(start) ?? empty(start));
}

// Down checks count against uptime; "degraded" (unused by the probers so far) counts as available.
export function uptimeRatio(total: number, down: number) {
  return total === 0 ? null : (total - down) / total;
}
