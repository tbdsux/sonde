// Internal GET /healthz for the Docker healthcheck: 200 only when pg-boss and sonde_app both answer.
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { db } from "@sonde/db";
import type { PgBoss } from "@sonde/queue";
import { logger } from "@sonde/shared/logger";
import { sql } from "drizzle-orm";

async function check(boss: PgBoss, req: IncomingMessage, res: ServerResponse) {
  if (req.method !== "GET" || req.url !== "/healthz") {
    res.writeHead(404).end();

    return;
  }

  try {
    const [installed] = await Promise.all([boss.isInstalled(), db.execute(sql`SELECT 1`)]);

    res.writeHead(installed ? 200 : 503, { "content-type": "text/plain" }).end(installed ? "ok" : "pg-boss not installed");
  } catch (err) {
    logger.warn({ err }, "healthz failed");
    res.writeHead(503, { "content-type": "text/plain" }).end("unhealthy");
  }
}

export function startHealthServer(boss: PgBoss, port: number) {
  return createServer((req, res) => {
    void check(boss, req, res);
  }).listen(port);
}
