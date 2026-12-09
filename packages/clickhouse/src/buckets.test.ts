import assert from "node:assert/strict";
import { test } from "node:test";
import { RANGE_SPECS } from "@sonde/shared";
import { bucketStarts, fillBuckets, uptimeRatio } from "./buckets";

// 2026-12-05 14:37:12 UTC
const NOW = Date.UTC(2026, 11, 5, 14, 37, 12) / 1000;

void test("bucketStarts ends with the bucket holding now and steps back evenly", () => {
  const starts = bucketStarts(NOW, 86_400, 3_600);

  assert.equal(starts.length, 24);
  assert.equal(starts.at(-1), Date.UTC(2026, 11, 5, 14) / 1000);
  assert.equal(starts[0], Date.UTC(2026, 11, 4, 15) / 1000);
  assert.ok(starts.every((start, index) => index === 0 || start - (starts[index - 1] ?? 0) === 3_600));
});

void test("daily buckets start at midnight UTC", () => {
  const starts = bucketStarts(NOW, 2_592_000, 86_400);

  assert.equal(starts.length, 30);
  assert.equal(starts.at(-1), Date.UTC(2026, 11, 5) / 1000);
  assert.equal(starts[0], Date.UTC(2026, 10, 6) / 1000);
});

void test("every range has a whole number of hour-aligned bar buckets", () => {
  for (const spec of Object.values(RANGE_SPECS)) {
    assert.equal(spec.seconds % spec.barSeconds, 0);
    assert.equal(spec.barSeconds % 3_600, 0);
    assert.equal(spec.seconds % spec.latencySeconds, 0);
  }
});

void test("fillBuckets keeps order, uses rows where present and fills the gaps", () => {
  const starts = [0, 10, 20, 30];
  const filled = fillBuckets(
    starts,
    [
      { start: 30, total: 3 },
      { start: 10, total: 1 },
      { start: 99, total: 9 },
    ],
    (start) => ({ start, total: 0 }),
  );

  assert.deepEqual(filled, [
    { start: 0, total: 0 },
    { start: 10, total: 1 },
    { start: 20, total: 0 },
    { start: 30, total: 3 },
  ]);
});

void test("uptimeRatio is null without checks and counts only down checks against uptime", () => {
  assert.equal(uptimeRatio(0, 0), null);
  assert.equal(uptimeRatio(4, 1), 0.75);
  assert.equal(uptimeRatio(5, 0), 1);
});
