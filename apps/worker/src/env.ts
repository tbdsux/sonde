// Worker-only env. @sonde/db, @sonde/clickhouse, @sonde/queue and @sonde/shared/crypto validate their own vars.
import { z } from "zod";

export const env = z
  .object({
    // Opt in to probing private/loopback/link-local targets (homelab/LAN monitoring).
    ALLOW_PRIVATE_NETWORK_PROBES: z.stringbool().default(false),
    // Internal /healthz listener. Not published by docker-compose.yml.
    HEALTHZ_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  })
  .parse(process.env);
