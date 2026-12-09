import { ORPCError, os } from "@orpc/server";
import { canManage } from "@sonde/shared";
import { getSession } from "~/lib/auth";
import type { RpcContext } from "./context";

export const publicProcedure = os.$context<RpcContext>();

export const authedProcedure = publicProcedure.use(async ({ context, next }) => {
  // Also extends a session in use: the browser gets the refreshed cookie, or it is logged out when the old one expires.
  const session = await getSession(context.headers, context.resHeaders);

  if (!session) {
    throw new ORPCError("UNAUTHORIZED");
  }

  return next({ context: { session } });
});

// Changes to monitors, channels and status pages need superadmin or admin.
export const adminProcedure = authedProcedure.use(({ context, next }) => {
  if (!canManage(context.session.user.role)) {
    throw new ORPCError("FORBIDDEN");
  }

  return next();
});
