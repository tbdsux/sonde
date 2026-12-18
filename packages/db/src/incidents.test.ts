// Runs the real migrations on in-memory Postgres (PGlite) to exercise idx_incidents_one_open_per_monitor.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { openIncident, resolveOpenIncident } from "./incidents";
import { incidentEvents, incidents, monitors } from "./schema";

const db = drizzle(new PGlite());
let monitorId = "";

before(async () => {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });

  const [monitor] = await db.insert(monitors).values({ name: "api", type: "http", targetUrl: "https://example.com" }).returning();

  assert.ok(monitor);
  assert.deepEqual(monitor.sslAlertThresholdDays, [14, 7]);
  // Public badges are opt-in.
  assert.equal(monitor.badgeEnabled, false);
  monitorId = monitor.id;
});

void test("one unresolved incident per monitor, then a new one after resolving", async () => {
  const cause = { monitorId, causeSummary: "Timed out", lastStatusCode: null };
  const first = await openIncident(db, cause);

  assert.ok(first);
  assert.equal(await openIncident(db, cause), null);

  // Acknowledged still counts as unresolved.
  await db.update(incidents).set({ status: "acknowledged" }).where(eq(incidents.id, first));
  assert.equal(await openIncident(db, cause), null);

  assert.equal(await resolveOpenIncident(db, monitorId), first);
  assert.equal(await resolveOpenIncident(db, monitorId), null);

  const [resolved] = await db.select().from(incidents).where(eq(incidents.id, first));

  assert.equal(resolved?.status, "resolved");
  assert.ok(resolved.resolvedAt);
  assert.ok((resolved.durationSeconds ?? -1) >= 0);

  const second = await openIncident(db, cause);

  assert.ok(second && second !== first);

  const events = await db.select({ type: incidentEvents.type }).from(incidentEvents).where(eq(incidentEvents.incidentId, first));

  assert.deepEqual(events.map(({ type }) => type).sort(), ["opened", "resolved"]);
});
