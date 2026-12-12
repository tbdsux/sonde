import { ORPCError } from "@orpc/server";
import { authenticationOptions } from "@tbdhdev/auth-passkey";
import { RP_ID, saveChallenge } from "~/lib/passkeys";
import { createRateLimiter } from "~/lib/rate-limit";
import { publicProcedure } from "../../procedures";

// Public and writes a row per call: capped per IP (X-Real-IP from nginx, as in login).
const isAllowed = createRateLimiter({ limit: 10, windowMs: 60_000 });

// Step 1 of a passkey sign-in: no allowCredentials, so the browser offers any passkey it holds for this site.
export const passkeyLoginOptions = publicProcedure.handler(async ({ context }) => {
  if (!isAllowed(context.headers.get("x-real-ip") ?? "direct")) {
    throw new ORPCError("TOO_MANY_REQUESTS", { message: "Too many attempts. Try again in a minute." });
  }

  const options = authenticationOptions({ rpId: RP_ID });
  const challengeId = await saveChallenge("passkey-login", options.challenge);

  return { challengeId, options };
});
