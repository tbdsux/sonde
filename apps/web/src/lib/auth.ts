// Email/password sessions: an opaque random token in an HttpOnly cookie, its SHA-256 in the sessions table.
import { createHash, randomBytes } from "node:crypto";
import { deleteCookie, getCookie, setCookie } from "@orpc/server/helpers";
import { accounts, db, sessions, users } from "@sonde/db";
import { and, eq, gt } from "drizzle-orm";
import { env } from "./env";
import { verifyPassword } from "./password";

const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 7 * DAY_MS;
// A session still in use a day after its last extension gets a fresh week.
const REFRESH_AFTER_MS = DAY_MS;

const secure = new URL(env.APP_URL).protocol === "https:";
// __Host-: the browser only keeps it Secure, host-only and on path /.
const COOKIE = secure ? "__Host-sonde_session" : "sonde_session";
const COOKIE_OPTIONS = { httpOnly: true, secure, sameSite: "lax", path: "/" } as const;

const USER_COLUMNS = { id: users.id, name: users.name, email: users.email, role: users.role };

// Unknown emails still pay for one scrypt run, so response time doesn't reveal which accounts exist. Precomputed (of a
// random, discarded password): a match is ignored anyway, and nothing runs scrypt at import time.
const DUMMY_HASH =
  "6363f91238f7e3cae2e63980dc5212a4:32bacf484e9da4dbfc1665b7f24bae3a2eb0ba0f33908685f8dedfd05232fb263f1600b262432975807a1b83915d5061b288af9bd3a4c00afaaa2ee06c8d22ae";

// Stored hashed: a leaked sessions table can't be replayed as cookies.
function hashToken(token: string) {
  return createHash("sha256").update(token).digest("base64url");
}

// `resHeaders` is undefined for in-process SSR calls: cookies set there are dropped.
export async function createSession(userId: string, resHeaders: Headers | undefined) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({ userId, token: hashToken(token), expiresAt });
  setCookie(resHeaders, COOKIE, token, { ...COOKIE_OPTIONS, expires: expiresAt });
}

// The signed-in user, or null. Extends a session in use and clears a cookie that no longer matches one.
// Only extends when it can also send the cookie: an SSR call (no `resHeaders`) would push the row's expiry past the
// browser cookie's, so the next HTTP call would skip the refresh and the cookie would expire under an active user.
export async function getSession(reqHeaders: Headers, resHeaders: Headers | undefined) {
  const token = getCookie(reqHeaders, COOKIE);

  if (!token) {
    return null;
  }

  const now = Date.now();
  const [row] = await db
    .select({ id: sessions.id, expiresAt: sessions.expiresAt, user: USER_COLUMNS })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.token, hashToken(token)), gt(sessions.expiresAt, new Date(now))))
    .limit(1);

  if (!row) {
    deleteCookie(resHeaders, COOKIE, COOKIE_OPTIONS);

    return null;
  }

  if (resHeaders && row.expiresAt.getTime() - now < SESSION_TTL_MS - REFRESH_AFTER_MS) {
    const expiresAt = new Date(now + SESSION_TTL_MS);

    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, row.id));
    setCookie(resHeaders, COOKIE, token, { ...COOKIE_OPTIONS, expires: expiresAt });
  }

  return { user: row.user };
}

// Starts a session and returns the user, or null for a wrong email or password.
export async function signIn(email: string, password: string, resHeaders: Headers | undefined) {
  const [row] = await db
    .select({ user: USER_COLUMNS, hash: accounts.password })
    .from(users)
    .innerJoin(accounts, and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential")))
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);
  // `||`: an empty stored hash falls back to the dummy and fails closed instead of throwing.
  const valid = await verifyPassword(row?.hash || DUMMY_HASH, password);

  if (!row?.hash || !valid) {
    return null;
  }

  await createSession(row.user.id, resHeaders);

  return row.user;
}

// Revokes the caller's session, if any, and clears the cookie. Returns the signed-out user's id, or null.
export async function signOut(reqHeaders: Headers, resHeaders: Headers | undefined) {
  const token = getCookie(reqHeaders, COOKIE);
  const [row] = token
    ? await db.delete(sessions).where(eq(sessions.token, hashToken(token))).returning({ userId: sessions.userId })
    : [];

  deleteCookie(resHeaders, COOKIE, COOKIE_OPTIONS);

  return row?.userId ?? null;
}
