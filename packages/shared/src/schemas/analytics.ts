// Time ranges the analytics views offer and their bucket sizes, in seconds. Client-safe.
export const ANALYTICS_RANGES = ["24h", "7d", "30d", "90d"] as const;

export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

// Bar and long-range latency buckets are whole hours, so the hourly rollup answers them exactly.
export const RANGE_SPECS = {
  "24h": { seconds: 86_400, barSeconds: 3_600, latencySeconds: 900 },
  "7d": { seconds: 604_800, barSeconds: 21_600, latencySeconds: 3_600 },
  "30d": { seconds: 2_592_000, barSeconds: 86_400, latencySeconds: 21_600 },
  "90d": { seconds: 7_776_000, barSeconds: 86_400, latencySeconds: 86_400 },
} as const satisfies Record<AnalyticsRange, { seconds: number; barSeconds: number; latencySeconds: number }>;
