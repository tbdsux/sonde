import { logger } from "@sonde/shared/logger";
import { signOut } from "~/lib/auth";
import { publicProcedure } from "../../procedures";

// Public, not authed: an authed check would first refresh the session it is about to delete, and an already-expired
// session would fail with 401 instead of logging out. It only ever revokes the caller's own cookie.
export const logout = publicProcedure.handler(async ({ context }) => {
  const userId = await signOut(context.headers, context.resHeaders);

  if (userId) {
    logger.info({ userId, ip: context.headers.get("x-real-ip") }, "logout");
  }

  return { ok: true };
});
