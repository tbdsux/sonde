import { ORPCError } from "@orpc/server";
import { passkeyLoginInputSchema } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { signInWithPasskey } from "~/lib/auth";
import { takeChallenge } from "~/lib/passkeys";
import { publicProcedure } from "../../procedures";

// Step 2 of a passkey sign-in. Guessing is moot: every attempt needs a fresh, rate-limited challenge.
export const passkeyLogin = publicProcedure.input(passkeyLoginInputSchema).handler(async ({ input, context }) => {
  const ip = context.headers.get("x-real-ip") ?? "direct";
  const challenge = await takeChallenge(input.challengeId, "passkey-login");

  if (!challenge) {
    throw new ORPCError("UNAUTHORIZED", { message: "The passkey request expired. Try again." });
  }

  const user = await signInWithPasskey(input.response, challenge, context.headers, context.resHeaders);

  if (!user) {
    logger.warn({ ip }, "passkey login failed");

    throw new ORPCError("UNAUTHORIZED", { message: "This passkey isn't valid for this Sonde instance" });
  }

  logger.info({ ip, userId: user.id, email: user.email }, "passkey login succeeded");

  return { user };
});
