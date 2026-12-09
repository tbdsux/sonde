import assert from "node:assert/strict";
import { test } from "node:test";
import { SsrfBlockedError, isBlockedAddress, resolveTarget } from "./ssrf-guard";

void test("blocks private, loopback and link-local addresses by default", () => {
  const blocked = ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.1.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"];

  for (const address of blocked) {
    assert.equal(isBlockedAddress(address, false), true, address);
  }

  for (const address of ["1.1.1.1", "93.184.215.14", "172.32.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isBlockedAddress(address, false), false, address);
  }
});

void test("ALLOW_PRIVATE_NETWORK_PROBES opens private ranges but never cloud metadata", () => {
  assert.equal(isBlockedAddress("127.0.0.1", true), false);
  assert.equal(isBlockedAddress("192.168.1.1", true), false);
  assert.equal(isBlockedAddress("169.254.169.254", true), true);
  assert.equal(isBlockedAddress("fd00:ec2::254", true), true);
});

void test("resolveTarget rejects hostnames and IP literals that resolve to blocked addresses", async () => {
  await assert.rejects(resolveTarget("localhost", false), SsrfBlockedError);
  await assert.rejects(resolveTarget("[::1]", false), SsrfBlockedError);
  await assert.rejects(resolveTarget("169.254.169.254", true), SsrfBlockedError);
  assert.equal((await resolveTarget("127.0.0.1", true)).address, "127.0.0.1");
});
