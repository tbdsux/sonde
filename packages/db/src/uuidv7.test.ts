import assert from "node:assert/strict";
import { test } from "node:test";
import { uuidv7 } from "./uuidv7";

void test("uuidv7 has the v7 version and RFC variant bits", () => {
  assert.match(uuidv7(), /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

void test("uuidv7 encodes the current time in the first 48 bits", () => {
  const before = Date.now();
  const timestamp = parseInt(uuidv7().replace("-", "").slice(0, 12), 16);

  assert.ok(timestamp >= before && timestamp <= Date.now());
});
