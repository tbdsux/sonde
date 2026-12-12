// WebAuthn settings and challenge storage for @tbdhdev/auth-passkey. A challenge is a verifications row: five minutes,
// single use, and bound by `identifier` to one purpose ("passkey-login", or "passkey-register:<userId>").
import { db, verifications } from "@sonde/db";
import { and, eq, gt } from "drizzle-orm";
import { env } from "./env";

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const appUrl = new URL(env.APP_URL);

// Passkeys are bound to APP_URL's host: changing it makes existing ones unusable.
export const RP_ID = appUrl.hostname;
export const RP_NAME = "Sonde";
export const EXPECTED = { rpId: RP_ID, origin: appUrl.origin };

export async function saveChallenge(identifier: string, challenge: string) {
  const [row] = await db
    .insert(verifications)
    .values({ identifier, value: challenge, expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) })
    .returning({ id: verifications.id });

  // INSERT … RETURNING always yields the row; this only narrows the type.
  if (!row) {
    throw new Error("Challenge insert returned no row");
  }

  return row.id;
}

// Deletes the challenge so its response can't be replayed. Null when it is unknown, expired or for another purpose.
export async function takeChallenge(id: string, identifier: string) {
  const [row] = await db
    .delete(verifications)
    .where(and(eq(verifications.id, id), eq(verifications.identifier, identifier), gt(verifications.expiresAt, new Date())))
    .returning({ value: verifications.value });

  return row?.value ?? null;
}
