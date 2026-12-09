// Applies Drizzle migrations to sonde_app, then seeds the first-run lock row.
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db } from "./client";
import { instanceSettings } from "./schema";

try {
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  await db.insert(instanceSettings).values({ id: 1 }).onConflictDoNothing();
} finally {
  await db.$client.end();
}
