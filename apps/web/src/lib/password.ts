import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// "<hex salt>:<hex key>" with Better Auth's scrypt parameters, so the hashes it stored still verify.
const N = 16_384;
const r = 16;
const KEY_LENGTH = 64;

function deriveKey(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    // maxmem: scrypt needs 128 * N * r bytes (32 MiB here), which is exactly Node's default limit.
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, { N, r, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) {
        reject(error);
      } else {
        resolve(key);
      }
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");

  return `${salt}:${(await deriveKey(password, salt)).toString("hex")}`;
}

export async function verifyPassword(hash: string, password: string) {
  const [salt, key] = hash.split(":");

  if (!salt || !key) {
    throw new Error("Invalid password hash");
  }

  const expected = Buffer.from(key, "hex");
  const actual = await deriveKey(password, salt);

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
