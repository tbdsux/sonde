// Runs the real migrations on in-memory Postgres (PGlite), then 0006's wrap step again on rows that predate it.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { monitors } from "./schema";

const migrations = new URL("../drizzle/", import.meta.url);
const db = drizzle(new PGlite());

before(async () => {
  await migrate(db, { migrationsFolder: fileURLToPath(migrations) });
});

void test("0006 wraps each standalone resource in a monitor; deleting a monitor deletes its resources", async () => {
  const [group] = await db.insert(monitors).values({ name: "shop", type: "group" }).returning();

  assert.ok(group);

  const [member] = await db.insert(monitors).values({ name: "cart", type: "http", targetUrl: "https://example.com", parentId: group.id }).returning();
  const [standalone] = await db.insert(monitors).values({ name: "api", type: "tcp", targetUrl: "db.example.com:5432", tags: ["prod"] }).returning();

  assert.ok(member && standalone);

  const file = await readFile(new URL("0006_monitor_resources.sql", migrations), "utf8");
  const wrap = file.split("--> statement-breakpoint").at(-1) ?? "";

  await db.execute(sql.raw(wrap));

  const [wrapped] = await db.select().from(monitors).where(eq(monitors.id, standalone.id));

  assert.ok(wrapped?.parentId);

  const [parent] = await db.select().from(monitors).where(eq(monitors.id, wrapped.parentId));

  assert.deepEqual([parent?.type, parent?.name, parent?.tags, parent?.parentId], ["group", "api", ["prod"], null]);
  assert.equal((await db.select().from(monitors).where(eq(monitors.id, member.id)))[0]?.parentId, group.id);
  assert.equal((await db.select().from(monitors)).length, 4);

  await db.delete(monitors).where(eq(monitors.id, group.id));
  assert.equal((await db.select().from(monitors).where(eq(monitors.id, member.id))).length, 0);
});
