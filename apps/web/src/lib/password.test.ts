import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, passwordNeedsRehash, verifyPassword } from "./password";

void test("verifies its own hashes and rejects other passwords", async () => {
  const hash = await hashPassword("hunter2hunter2");

  assert.match(hash, /^\$scrypt\$/);
  assert.equal(passwordNeedsRehash(hash), false);
  assert.equal(await verifyPassword(hash, "hunter2hunter2"), true);
  assert.equal(await verifyPassword(hash, "hunter2hunter3"), false);
  assert.notEqual(await hashPassword("hunter2hunter2"), hash);
});

void test("verifies a hash Better Auth 1.7 stored and flags it for rehashing", async () => {
  const stored =
    "f5d3ac91c7ce541f42b377a0ba7883ce:3844818b1142d893337c95f8a456f5a4c534e4bf40956d8519d0af85dc84a030dcdbbe0b172c155c9fa23937e9f14e11827283f0e528e5c45b819d5195cd56d3";

  assert.equal(await verifyPassword(stored, "correct horse battery staple"), true);
  assert.equal(await verifyPassword(stored, "correct horse battery"), false);
  assert.equal(passwordNeedsRehash(stored), true);
});

void test("rejects a malformed stored hash instead of passing it", async () => {
  assert.equal(await verifyPassword("not-a-hash", "anything"), false);
  assert.equal(await verifyPassword("$scrypt$garbage", "anything"), false);
});
