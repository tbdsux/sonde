import assert from "node:assert/strict";
import { test } from "node:test";
import { overallStatus } from "./status-summary";

void test("overallStatus ignores paused and pending monitors", () => {
  assert.equal(overallStatus([]).tone, "none");
  assert.equal(overallStatus(["paused", "pending"]).tone, "none");
  assert.equal(overallStatus(["up", "paused"]).tone, "up");
  assert.equal(overallStatus(["up", "down", "pending"]).tone, "partial");
  assert.equal(overallStatus(["down", "paused"]).tone, "down");
});
