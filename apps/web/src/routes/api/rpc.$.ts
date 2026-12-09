import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { ResponseHeadersPlugin } from "@orpc/server/plugins";
import { logger } from "@sonde/shared/logger";
import { createFileRoute } from "@tanstack/react-router";
import { env } from "~/lib/env";
import { appRouter } from "~/orpc/routers/_route";

const ALLOWED_ORIGIN = new URL(env.APP_URL).origin;

const handler = new RPCHandler(appRouter, {
  plugins: [new ResponseHeadersPlugin()],
  interceptors: [
    onError((error) => {
      if (error instanceof ORPCError && error.status < 500) {
        return;
      }

      logger.error({ err: error }, "oRPC request failed");
    }),
  ],
});

export const Route = createFileRoute("/api/rpc/$")({
  server: {
    handlers: {
      // POST only: the RPC client never uses another method, and a HEAD would still run a procedure (e.g. logout).
      POST: async ({ request }) => {
        // CSRF defense-in-depth next to SameSite=Lax cookies. Fails closed: browsers send Origin on every POST, and
        // SSR calls the router in-process, so a request without it is not from the dashboard.
        if (request.headers.get("origin") !== ALLOWED_ORIGIN) {
          return new Response("Forbidden origin", { status: 403 });
        }

        const { response } = await handler.handle(request, {
          prefix: "/api/rpc",
          context: { headers: request.headers },
        });

        return response ?? new Response("Not found", { status: 404 });
      },
    },
  },
});
