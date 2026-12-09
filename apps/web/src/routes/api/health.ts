import { clickhouse } from "@sonde/clickhouse";
import { db } from "@sonde/db";
import { createFileRoute } from "@tanstack/react-router";
import { sql } from "drizzle-orm";

// Liveness/readiness for the Docker healthcheck: 200 only when sonde_app and ClickHouse both answer.
export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const [postgres, ch] = await Promise.allSettled([db.execute(sql`SELECT 1`), clickhouse.ping()]);
        const checks = {
          postgres: postgres.status === "fulfilled",
          clickhouse: ch.status === "fulfilled" && ch.value.success,
        };
        const healthy = checks.postgres && checks.clickhouse;

        return Response.json({ status: healthy ? "ok" : "unhealthy", ...checks }, { status: healthy ? 200 : 503 });
      },
    },
  },
});
