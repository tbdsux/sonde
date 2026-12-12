import { ORPCError } from "@orpc/server";
import { db, passkeys } from "@sonde/db";
import { registerPasskeyInputSchema } from "@sonde/shared";
import { logger } from "@sonde/shared/logger";
import { PasskeyError, verifyRegistration } from "@tbdhdev/auth-passkey";
import { EXPECTED, takeChallenge } from "~/lib/passkeys";
import { authedProcedure } from "../../procedures";

// Step 2 of adding a passkey: verify the new credential against the caller's challenge and store it.
export const register = authedProcedure.input(registerPasskeyInputSchema).handler(async ({ input, context }) => {
  const userId = context.session.user.id;
  const challenge = await takeChallenge(input.challengeId, `passkey-register:${userId}`);

  if (!challenge) {
    throw new ORPCError("BAD_REQUEST", { message: "The passkey request expired. Try again." });
  }

  const { passkey } = await verifyRegistration(input.response, { challenge, ...EXPECTED }).catch((error: unknown) => {
    if (error instanceof PasskeyError) {
      logger.warn({ userId, err: error }, "passkey registration rejected");

      throw new ORPCError("BAD_REQUEST", { message: "Couldn't verify the passkey. Try again." });
    }

    throw error;
  });
  const [row] = await db
    .insert(passkeys)
    .values({ ...passkey, userId, name: input.name })
    .onConflictDoNothing({ target: passkeys.credentialID })
    .returning({ id: passkeys.id });

  if (!row) {
    throw new ORPCError("CONFLICT", { message: "This passkey is already registered" });
  }

  logger.info({ userId, passkeyId: row.id }, "passkey added");

  return { id: row.id };
});
