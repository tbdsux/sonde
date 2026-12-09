import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { z } from "zod";
import * as schema from "./schema";

const { DATABASE_URL } = z.object({ DATABASE_URL: z.url() }).parse(process.env);

// Every DB call has an explicit timeout.
// shortcut: migrations share this 30s statement cap, fine for small personal-instance tables; give migrate.ts its own client if one ever runs longer.
export const db = drizzle(
  postgres(DATABASE_URL, { connect_timeout: 10, connection: { statement_timeout: 30_000 } }),
  { schema },
);
