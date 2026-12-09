import { createClient } from "@clickhouse/client";
import { z } from "zod";

const env = z
  .object({
    CLICKHOUSE_URL: z.url(),
    CLICKHOUSE_USER: z.string().min(1),
    CLICKHOUSE_PASSWORD: z.string(),
    CLICKHOUSE_DATABASE: z.string().min(1),
  })
  .parse(process.env);

// Server-side batching: inserts are buffered by ClickHouse, and acknowledged once flushed.
export const clickhouse = createClient({
  url: env.CLICKHOUSE_URL,
  username: env.CLICKHOUSE_USER,
  password: env.CLICKHOUSE_PASSWORD,
  database: env.CLICKHOUSE_DATABASE,
  request_timeout: 30_000, // Explicit DB timeout
  clickhouse_settings: {
    async_insert: 1,
    wait_for_async_insert: 1,
  },
});
