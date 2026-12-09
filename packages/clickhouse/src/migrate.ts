// Applies migrations/*.sql in name order, once each. One statement per file (the HTTP interface runs one at a time).
import { readdir, readFile } from "node:fs/promises";
import { clickhouse } from "./client";

const MIGRATIONS_DIR = new URL("../migrations/", import.meta.url);

try {
  await clickhouse.command({
    query:
      "CREATE TABLE IF NOT EXISTS schema_migrations (name String, applied_at DateTime64(3, 'UTC') DEFAULT now64(3)) ENGINE = MergeTree ORDER BY name",
  });

  const applied = await clickhouse.query({ query: "SELECT name FROM schema_migrations", format: "JSONEachRow" });
  const appliedNames = new Set((await applied.json<{ name: string }>()).map((row) => row.name));
  const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith(".sql")).sort();

  for (const file of files) {
    if (appliedNames.has(file)) {
      continue;
    }

    await clickhouse.command({ query: await readFile(new URL(file, MIGRATIONS_DIR), "utf8") });
    await clickhouse.insert({ table: "schema_migrations", values: [{ name: file }], format: "JSONEachRow" });
  }
} finally {
  await clickhouse.close();
}
