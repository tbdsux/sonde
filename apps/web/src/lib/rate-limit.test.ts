import assert from "node:assert/strict";
import { test } from "node:test";
import { createRateLimiter } from "./rate-limit";

void test("allows `limit` hits per key per window, then blocks until the window resets", () => {
  const isAllowed = createRateLimiter({ limit: 2, windowMs: 1000 });

  assert.equal(isAllowed("a", 0), true);
  assert.equal(isAllowed("a", 10), true);
  assert.equal(isAllowed("a", 20), false);
  assert.equal(isAllowed("b", 20), true);
  assert.equal(isAllowed("a", 1000), true);
});

void test("stays bounded under a flood of unique keys", () => {
  const isAllowed = createRateLimiter({ limit: 1, windowMs: 60_000 });

  for (let index = 0; index < 50_000; index += 1) {
    assert.equal(isAllowed(`flood-${String(index)}`, 0), true);
  }

  // The newest keys are still counted; the oldest were evicted to make room.
  assert.equal(isAllowed("flood-49999", 1), false);
  assert.equal(isAllowed("flood-0", 1), true);
});

void test("a repeat hit at capacity evicts nothing, so a blocked key can't reset itself", () => {
  const isAllowed = createRateLimiter({ limit: 1, windowMs: 60_000 });

  assert.equal(isAllowed("target", 0), true);

  for (let index = 1; index < 10_000; index += 1) {
    isAllowed(`fill-${String(index)}`, 0);
  }

  // The Map is full with "target" oldest: repeat hits must not evict it (that would reset its count).
  for (let index = 0; index < 100; index += 1) {
    assert.equal(isAllowed("target", 1), false);
  }

  assert.equal(isAllowed("fill-1", 1), false);
});
