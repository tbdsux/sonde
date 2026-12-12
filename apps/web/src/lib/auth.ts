// Email/password sessions via @tbdhdev/auth-session: an opaque random token in an HttpOnly cookie, its SHA-256 in the
// sessions table.
import { accounts, db, passkeys, sessions, users } from "@sonde/db";
import { type AuthenticationResponse, PasskeyError, verifyAuthentication } from "@tbdhdev/auth-passkey";
import { createDatabaseSession, parseCookies, serializeCookie } from "@tbdhdev/auth-session";
import { and, eq, ne } from "drizzle-orm";
import { env } from "./env";
import { EXPECTED } from "./passkeys";
import { hashPassword, passwordNeedsRehash, verifyPassword } from "./password";

const DAY_S = 24 * 60 * 60;
const SESSION_TTL_S = 7 * DAY_S;
// A session still in use a day after its last extension gets a fresh week.
const REFRESH_AFTER_S = DAY_S;

const secure = new URL(env.APP_URL).protocol === "https:";
// __Host-: the browser only keeps it Secure, host-only and on path /.
const COOKIE = secure ? "__Host-sonde_session" : "sonde_session";
// The library defaults to HttpOnly, SameSite=Lax, Path=/ and Secure; plain-http instances must drop Secure.
const COOKIE_OPTIONS = { secure };

const dbSession = createDatabaseSession({ maxAge: SESSION_TTL_S, cookieName: COOKIE, cookie: COOKIE_OPTIONS });

const USER_COLUMNS = { id: users.id, name: users.name, email: users.email, role: users.role };

// Unknown emails still pay for one hash run, so response time doesn't reveal which accounts exist. Precomputed (of a
// random, discarded password): a match is ignored anyway, and nothing hashes at import time.
const DUMMY_HASH = "$scrypt$ln=14,r=8,p=5$SycJob+BBhlNYWC0rz6Ouw$65YfeHJTqzCZDYiGD5xoS7oqBfMQ+6s1S54Qm82/92w";

// `resHeaders` is undefined for in-process SSR calls: cookies set there are dropped. The user agent and IP (X-Real-IP,
// set by nginx) only label the session in settings.
export async function createSession(userId: string, reqHeaders: Headers, resHeaders: Headers | undefined) {
  const { session, cookie } = await dbSession.create(userId, {
    ipAddress: reqHeaders.get("x-real-ip") ?? undefined,
    userAgent: reqHeaders.get("user-agent")?.slice(0, 512),
  });

  await db.insert(sessions).values(session);
  resHeaders?.append("Set-Cookie", cookie);
}

// The signed-in user, or null. Extends a session in use and clears a cookie that no longer matches one.
// Only extends when it can also send the cookie: an SSR call (no `resHeaders`) would push the row's expiry past the
// browser cookie's, so the next HTTP call would skip the refresh and the cookie would expire under an active user.
export async function getSession(reqHeaders: Headers, resHeaders: Headers | undefined) {
  const token = parseCookies(reqHeaders.get("cookie"))[COOKIE];

  if (!token) {
    return null;
  }

  // `find` gets the token's hash; the library rejects malformed tokens and expired rows.
  const row = await dbSession.get(reqHeaders, async (tokenHash) => {
    const [found] = await db
      .select({ id: sessions.id, expiresAt: sessions.expiresAt, user: USER_COLUMNS })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.token, tokenHash))
      .limit(1);

    return found;
  });

  if (!row) {
    resHeaders?.append("Set-Cookie", dbSession.destroy());

    return null;
  }

  const now = Date.now();

  if (resHeaders && row.expiresAt.getTime() - now < (SESSION_TTL_S - REFRESH_AFTER_S) * 1000) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(now + SESSION_TTL_S * 1000) })
      .where(eq(sessions.id, row.id));
    // The library doesn't slide sessions: re-send the same token with a fresh Max-Age.
    resHeaders.append("Set-Cookie", serializeCookie(COOKIE, token, { ...COOKIE_OPTIONS, maxAge: SESSION_TTL_S }));
  }

  return { id: row.id, user: row.user };
}

// Starts a session and returns the user, or null for a wrong email or password.
export async function signIn(email: string, password: string, reqHeaders: Headers, resHeaders: Headers | undefined) {
  const [row] = await db
    .select({ user: USER_COLUMNS, accountId: accounts.id, hash: accounts.password })
    .from(users)
    .innerJoin(accounts, and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential")))
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  // `||`: an empty stored hash falls back to the dummy and fails closed.
  const valid = await verifyPassword(row?.hash || DUMMY_HASH, password);

  if (!row?.hash || !valid) {
    return null;
  }

  // Moves Better Auth hashes (and older settings) to the current format while the plain password is at hand.
  if (passwordNeedsRehash(row.hash)) {
    await db
      .update(accounts)
      .set({ password: await hashPassword(password) })
      .where(eq(accounts.id, row.accountId));
  }

  await createSession(row.user.id, reqHeaders, resHeaders);

  return row.user;
}

// False for a wrong current password. Signs out the user's other sessions: whoever knew the old password may hold one.
export async function changeUserPassword(userId: string, keepSessionId: string, currentPassword: string, newPassword: string) {
  const [account] = await db
    .select({ id: accounts.id, hash: accounts.password })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
    .limit(1);

  if (!account?.hash || !(await verifyPassword(account.hash, currentPassword))) {
    return false;
  }

  const hash = await hashPassword(newPassword);

  await db.transaction(async (tx) => {
    await tx.update(accounts).set({ password: hash }).where(eq(accounts.id, account.id));
    await tx.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
  });

  return true;
}

// Starts a session for the passkey's owner and returns the user, or null for an unknown passkey or a failed check.
// `challenge` is the one this response must sign, already taken from storage.
export async function signInWithPasskey(
  response: AuthenticationResponse,
  challenge: string,
  reqHeaders: Headers,
  resHeaders: Headers | undefined,
) {
  const [row] = await db
    .select({ id: passkeys.id, credentialID: passkeys.credentialID, publicKey: passkeys.publicKey, counter: passkeys.counter, user: USER_COLUMNS })
    .from(passkeys)
    .innerJoin(users, eq(users.id, passkeys.userId))
    .where(eq(passkeys.credentialID, response.id))
    .limit(1);

  if (!row) {
    return null;
  }

  let counter: number;

  try {
    counter = await verifyAuthentication(response, { challenge, ...EXPECTED }, row);
  } catch (error) {
    if (error instanceof PasskeyError) {
      return null;
    }

    throw error;
  }

  await db.update(passkeys).set({ counter }).where(eq(passkeys.id, row.id));
  await createSession(row.user.id, reqHeaders, resHeaders);

  return row.user;
}

// Revokes the caller's session, if any, and clears the cookie. Returns the signed-out user's id, or null.
export async function signOut(reqHeaders: Headers, resHeaders: Headers | undefined) {
  // Deletes inside `find`, the only place the library hands out the token's hash.
  const row = await dbSession.get(reqHeaders, async (tokenHash) => {
    const [deleted] = await db
      .delete(sessions)
      .where(eq(sessions.token, tokenHash))
      .returning({ userId: sessions.userId, expiresAt: sessions.expiresAt });

    return deleted;
  });

  resHeaders?.append("Set-Cookie", dbSession.destroy());

  return row?.userId ?? null;
}
