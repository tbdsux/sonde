// Runs the real migrations on in-memory Postgres (PGlite), then 0006's and 0007's data steps again on rows that predate
// them.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { monitorNotificationChannels, monitors, notificationChannels } from "./schema";

const migrations = new URL("../drizzle/", import.meta.url);
const db = drizzle(new PGlite());

async function statementsOf(file: string) {
  return (await readFile(new URL(file, migrations), "utf8")).split("--> statement-breakpoint");
}

before(async () => {
  await migrate(db, { migrationsFolder: fileURLToPath(migrations) });
});

void test("0006 wraps each standalone resource in a monitor; deleting a monitor deletes its resources", async () => {
  const [group] = await db.insert(monitors).values({ name: "shop", type: "group" }).returning();

  assert.ok(group);

  const [member] = await db.insert(monitors).values({ name: "cart", type: "http", targetUrl: "https://example.com", parentId: group.id }).returning();
  const [standalone] = await db.insert(monitors).values({ name: "api", type: "tcp", targetUrl: "db.example.com:5432", tags: ["prod"] }).returning();

  assert.ok(member && standalone);

  await db.execute(sql.raw((await statementsOf("0006_monitor_resources.sql")).at(-1) ?? ""));

  const [wrapped] = await db.select().from(monitors).where(eq(monitors.id, standalone.id));

  assert.ok(wrapped?.parentId);

  const [parent] = await db.select().from(monitors).where(eq(monitors.id, wrapped.parentId));

  assert.deepEqual([parent?.type, parent?.name, parent?.tags, parent?.parentId], ["group", "api", ["prod"], null]);
  assert.equal((await db.select().from(monitors).where(eq(monitors.id, member.id)))[0]?.parentId, group.id);
  assert.equal((await db.select().from(monitors)).length, 4);

  await db.delete(monitors).where(eq(monitors.id, group.id));
  assert.equal((await db.select().from(monitors).where(eq(monitors.id, member.id))).length, 0);
});

void test("0007 moves resources' alert channels up to their monitor", async () => {
  const [group] = await db.insert(monitors).values({ name: "billing", type: "group" }).returning();

  assert.ok(group);

  const resources = await db
    .insert(monitors)
    .values([
      { name: "api", type: "http", targetUrl: "https://example.com", parentId: group.id },
      { name: "db", type: "tcp", targetUrl: "db.example.com:5432", parentId: group.id },
    ])
    .returning();
  const channels = await db
    .insert(notificationChannels)
    .values([
      { name: "ops", type: "webhook", configEncrypted: "x" },
      { name: "pager", type: "discord", configEncrypted: "x" },
    ])
    .returning();
  const [api, database] = resources;
  const [ops, pager] = channels;

  assert.ok(api && database && ops && pager);
  await db.insert(monitorNotificationChannels).values([
    { monitorId: api.id, channelId: ops.id },
    { monitorId: database.id, channelId: ops.id },
    { monitorId: database.id, channelId: pager.id },
  ]);

  for (const statement of await statementsOf("0007_monitor_channels.sql")) {
    await db.execute(sql.raw(statement));
  }

  const links = await db.select().from(monitorNotificationChannels);

  assert.deepEqual(
    links.map((link) => `${link.monitorId === group.id ? "monitor" : link.monitorId}:${link.channelId === ops.id ? "ops" : "pager"}`).sort(),
    ["monitor:ops", "monitor:pager"],
  );
});
