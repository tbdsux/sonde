import { timingSafeEqual } from "node:crypto";
import { hash, needsRehash, scrypt, verify } from "@tbdhdev/auth-password";

// scrypt N=2^14, r=8, p=5: one of OWASP's recommended settings. needsRehash compares against these.
const HASH_OPTIONS = { algorithm: "scrypt" } as const;

export function hashPassword(password: string) {
  return hash(password, HASH_OPTIONS);
}

// True for Better Auth's "<hex salt>:<hex key>" hashes too: sign-in replaces them with the current format.
export function passwordNeedsRehash(stored: string) {
  return needsRehash(stored, HASH_OPTIONS);
}

// Accepts this library's hashes and the Better Auth ones stored before it. A malformed hash returns false.
export async function verifyPassword(stored: string, password: string) {
  if (stored.startsWith("$")) {
    return verify(password, stored);
  }

  const [salt, key] = stored.split(":");

  if (!salt || !key) {
    return false;
  }

  // Better Auth hashes the hex salt as text, NFKC-normalizes the password and uses N=16384, r=16, p=1, 64-byte keys.
  const actual = await scrypt(password.normalize("NFKC"), new TextEncoder().encode(salt), {
    cost: 16_384,
    blockSize: 16,
    parallelization: 1,
    keyLength: 64,
  });
  const expected = Buffer.from(key, "hex");

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
