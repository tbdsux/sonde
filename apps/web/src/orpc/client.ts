import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createRouterClient } from "@orpc/server";
import type { RouterClient } from "@orpc/server";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { appRouter } from "./routers/_route";
import type { AppRouter } from "./routers/_route";

// SSR calls the router in-process with the incoming request's cookies; the browser goes over HTTP.
const getClient = createIsomorphicFn()
  .server(
    (): RouterClient<AppRouter> =>
      createRouterClient(appRouter, { context: () => ({ headers: getRequestHeaders() }) }),
  )
  .client(
    (): RouterClient<AppRouter> => createORPCClient(new RPCLink({ url: `${window.location.origin}/api/rpc` })),
  );

export const client = getClient();

export const orpc = createTanstackQueryUtils(client);
