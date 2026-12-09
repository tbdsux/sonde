import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("hex");

const { decryptSecret, encryptSecret } = await import("./crypto");

void test("round-trips plaintext, with a fresh IV each time", () => {
  const secret = '{"Authorization":"Bearer t0ken ✓"}';
  const first = encryptSecret(secret);

  assert.notEqual(first, encryptSecret(secret));
  assert.equal(decryptSecret(first), secret);
  assert.ok(!first.includes("t0ken"));
});

void test("rejects a tampered ciphertext", () => {
  const bytes = Buffer.from(encryptSecret("hello"), "base64");

  bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 1;

  assert.throws(() => decryptSecret(bytes.toString("base64")));
});

void test("rejects truncated payloads and auth tags", () => {
  const bytes = Buffer.from(encryptSecret("hello"), "base64");
  // Same IV and ciphertext, but only the first 4 bytes of the tag.
  const shortTag = Buffer.concat([bytes.subarray(0, 12 + 4), bytes.subarray(28)]);

  assert.throws(() => decryptSecret(shortTag.toString("base64")));
  assert.throws(() => decryptSecret(bytes.subarray(0, 20).toString("base64")), /Invalid encrypted payload/);
});
