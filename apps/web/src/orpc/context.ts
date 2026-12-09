import type { ResponseHeadersPluginContext } from "@orpc/server/plugins";

// `resHeaders` is set by the HTTP handler; server-side calls during SSR have none.
export interface RpcContext extends ResponseHeadersPluginContext {
  headers: Headers;
}
