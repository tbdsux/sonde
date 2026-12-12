import { ORPCError } from "@orpc/server";
import { changePasswordInputSchema } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { changeUserPassword } from "~/lib/auth";
import { createRateLimiter } from "~/lib/rate-limit";
import { authedProcedure } from "../../procedures";

// Per user: a stolen session can't use this to guess the current password.
const isAllowed = createRateLimiter({ limit: 5, windowMs: 60_000 });

export const changePassword = authedProcedure.input(changePasswordInputSchema).handler(async ({ input, context }) => {
  const { id: sessionId, user } = context.session;

  if (!isAllowed(user.id)) {
    throw new ORPCError("TOO_MANY_REQUESTS", { message: "Too many attempts. Try again in a minute." });
  }

  if (!(await changeUserPassword(user.id, sessionId, input.currentPassword, input.newPassword))) {
    logger.warn({ userId: user.id }, "password change failed: wrong current password");

    throw new ORPCError("BAD_REQUEST", { message: "Your current password is incorrect" });
  }

  logger.info({ userId: user.id }, "password changed");

  return { ok: true };
});
