import assert from "node:assert/strict";
import { test } from "node:test";
import { barStatus, formatBucket, formatUptime } from "./analytics-format";

void test("formatUptime floors to two decimals without float error", () => {
  assert.equal(formatUptime(null), "—");
  assert.equal(formatUptime(1), "100.00%");
  assert.equal(formatUptime(0.99996), "99.99%");
  assert.equal(formatUptime(0.29), "29.00%");
  assert.equal(formatUptime(0), "0.00%");
});

void test("barStatus separates empty, clean, partial and fully down buckets", () => {
  assert.equal(barStatus({ total: 0, down: 0 }), "none");
  assert.equal(barStatus({ total: 5, down: 0 }), "up");
  assert.equal(barStatus({ total: 5, down: 2 }), "partial");
  assert.equal(barStatus({ total: 5, down: 5 }), "down");
});

void test("daily buckets are labelled with their UTC date, even west of UTC", () => {
  // Node picks up a TZ change at runtime; local midnight here is still Dec 4.
  process.env.TZ = "America/Los_Angeles";

  assert.match(formatBucket(Date.UTC(2026, 11, 5) / 1000, 86_400), /\b5\b/);
});
