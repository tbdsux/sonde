import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { probeTcp } from "./tcp";

void test("is up when the port accepts, down when refused or blocked", async () => {
  const server = createServer((socket) => socket.end());

  server.listen(0, "127.0.0.1");
  await once(server, "listening");

  const target = `127.0.0.1:${String((server.address() as AddressInfo).port)}`;

  assert.equal((await probeTcp({ target, timeoutMs: 1000 }, { allowPrivate: true })).status, "up");
  assert.equal((await probeTcp({ target, timeoutMs: 1000 }, { allowPrivate: false })).errorCode, "ssrf_blocked");
  server.close();
  await once(server, "close");
  assert.equal((await probeTcp({ target, timeoutMs: 1000 }, { allowPrivate: true })).errorCode, "connection_error");
});
