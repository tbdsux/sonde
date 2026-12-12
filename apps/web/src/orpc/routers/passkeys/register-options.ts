import { db, passkeys } from "@sonde/db";
import { registrationOptions } from "@tbdhdev/auth-passkey";
import { eq } from "drizzle-orm";
import { RP_ID, RP_NAME, saveChallenge } from "~/lib/passkeys";
import { authedProcedure } from "../../procedures";

// Step 1 of adding a passkey: options for navigator.credentials.create(), and the id of the challenge they carry.
export const registerOptions = authedProcedure.handler(async ({ context }) => {
  const { user } = context.session;
  // So the browser refuses an authenticator that already holds one of this user's passkeys.
  const existing = await db
    .select({ credentialID: passkeys.credentialID, transports: passkeys.transports })
    .from(passkeys)
    .where(eq(passkeys.userId, user.id));
  const options = registrationOptions({
    rpId: RP_ID,
    rpName: RP_NAME,
    user: { id: user.id, name: user.email, displayName: user.name },
    excludeCredentials: existing,
  });
  const challengeId = await saveChallenge(`passkey-register:${user.id}`, options.challenge);

  return { challengeId, options };
});
