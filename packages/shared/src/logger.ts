// Server-only structured logger. Import it as @sonde/shared/logger, never from client code.
import { pino } from "pino";
import { z } from "zod";

const { LOG_LEVEL } = z
  .object({ LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info") })
  .parse(process.env);

// Drizzle puts a failed query's bound values (heartbeat tokens, password hashes) in its message: log the driver error
// (its query and parameters are non-enumerable) instead.
function redactQueryParams(err: unknown) {
  return err instanceof Error && "params" in err && err.cause instanceof Error ? err.cause : err;
}

export const logger = pino({
  level: LOG_LEVEL,
  serializers: { err: (err: unknown) => pino.stdSerializers.err(redactQueryParams(err) as Error) },
});
