import { ORPCError } from "@orpc/server";
import { ANALYTICS_RANGES } from "@sonde/shared";
import { z } from "zod";
import { getSession } from "~/lib/auth";
import { createRateLimiter } from "~/lib/rate-limit";
import { getPublicStatusPage } from "~/lib/status-pages";
import { publicProcedure } from "../../procedures";

// Each view runs ClickHouse queries, so cap it per visitor. A page refreshes once a minute.
// shortcut: no shared cache, every visitor's view queries the databases; cache per slug if pages get heavy traffic.
const isAllowed = createRateLimiter({ limit: 60, windowMs: 60_000 });

// Public: no session needed. Signed-in users may also preview unpublished pages.
export const view = publicProcedure
  .input(z.object({ slug: z.string().max(64), range: z.enum(ANALYTICS_RANGES) }))
  .handler(async ({ input, context }) => {
    // nginx sets X-Real-IP (docker/nginx/snippets/sonde-proxy.conf); without a proxy every visitor shares one bucket.
    if (!isAllowed(context.headers.get("x-real-ip") ?? "direct")) {
      throw new ORPCError("TOO_MANY_REQUESTS", { message: "Too many requests, try again in a minute" });
    }

    // Forwards a refreshed (or cleared) session cookie, like authedProcedure.
    const session = await getSession(context.headers, context.resHeaders);
    const page = await getPublicStatusPage(input.slug, input.range, session !== null);

    if (!page) {
      throw new ORPCError("NOT_FOUND", { message: "There is no status page at this address" });
    }

    return page;
  });
