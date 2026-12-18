import assert from "node:assert/strict";
import { test } from "node:test";
import { averageUptime, earliestExpiry, groupStatus, nestMonitors, sumBars } from "./monitor-groups";

void test("groupStatus: any member down is down, paused and pending don't count", () => {
  assert.equal(groupStatus([]), "pending");
  assert.equal(groupStatus(["up", "down", "paused"]), "down");
  assert.equal(groupStatus(["up", "pending"]), "up");
  assert.equal(groupStatus(["paused", "paused"]), "paused");
  assert.equal(groupStatus(["paused", "pending"]), "pending");
});

void test("averageUptime skips members without data", () => {
  const empty = { uptime: { "24h": null, "7d": null, "30d": null, "90d": null }, avgResponseMs24h: null };
  const member = (ratio: number | null) => ({ ...empty, uptime: { ...empty.uptime, "24h": ratio } });

  assert.equal(averageUptime([member(1), member(0.5), member(null)]).uptime["24h"], 0.75);
  assert.deepEqual(averageUptime([]), empty);
});

void test("sumBars adds strips bucket by bucket", () => {
  const strip = (down: number) => [{ start: 0, total: 2, down }, { start: 60, total: 0, down: 0 }];

  assert.deepEqual(sumBars([strip(1), strip(2)]), [{ start: 0, total: 4, down: 3 }, { start: 60, total: 0, down: 0 }]);
  assert.deepEqual(sumBars([]), []);
});

void test("nestMonitors puts members right after their group", () => {
  const rows = [
    { id: "a", parentId: "g" },
    { id: "g", parentId: null },
    { id: "s", parentId: null },
  ];

  assert.deepEqual(
    nestMonitors(rows).map(({ monitor, isMember }) => `${monitor.id}${isMember ? "*" : ""}`),
    ["g", "a*", "s"],
  );
});

void test("earliestExpiry takes the first certificate to run out, skipping members without one", () => {
  const soon = new Date("2027-01-01T00:00:00Z");
  const later = new Date("2027-06-01T00:00:00Z");

  assert.equal(earliestExpiry([later, null, soon]), soon);
  assert.equal(earliestExpiry([null, null]), null);
  assert.equal(earliestExpiry([]), null);
});
