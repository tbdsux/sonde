// Server-only env for apps/web. @sonde/db validates DATABASE_URL itself.
import { z } from "zod";

export const env = z
  .object({
    // http(s) only: another scheme (e.g. mailto:) has the origin "null", which sandboxed iframes also send.
    APP_URL: z.url({ protocol: /^https?$/ }),
  })
  .parse(process.env);
