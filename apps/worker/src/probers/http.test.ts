import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import type { HttpProbeInput } from "./http";
import { matchesStatusCodes, probeHttp } from "./http";

const DELAY_MS = 150;

const server = createServer((request, response) => {
  if (request.url === "/slow") {
    setTimeout(() => response.end("hello sonde"), DELAY_MS);

    return;
  }

  if (request.url === "/redirect") {
    response.writeHead(302, { location: "/ok" }).end();

    return;
  }

  if (request.url === "/hang") {
    return;
  }

  if (request.url === "/see-other") {
    response.writeHead(303, { location: "/echo" }).end();

    return;
  }

  if (request.url === "/to-other-origin") {
    response.writeHead(302, { location: `${otherBase}/echo` }).end();

    return;
  }

  if (request.url === "/to-self") {
    response.writeHead(302, { location: "/echo" }).end();

    return;
  }

  if (request.url === "/echo") {
    response.end(JSON.stringify(request.headers));

    return;
  }

  response.writeHead(request.url === "/ok" ? 200 : 500).end("body text");
});
// Another port is another origin.
const other = createServer((request, response) => {
  response.end(JSON.stringify(request.headers));
});
let base = "";
let otherBase = "";

before(async () => {
  server.listen(0, "127.0.0.1");
  other.listen(0, "127.0.0.1");
  await Promise.all([once(server, "listening"), once(other, "listening")]);
  base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  otherBase = `http://127.0.0.1:${String((other.address() as AddressInfo).port)}`;
});

after(() => {
  for (const each of [server, other]) {
    each.closeAllConnections();
    each.close();
  }
});

function input(path: string, overrides: Partial<HttpProbeInput> = {}): HttpProbeInput {
  return { url: `${base}${path}`, method: "GET", headers: {}, body: null, expectedStatusCodes: "200-299", keyword: null, timeoutMs: 2000, ...overrides };
}

const allowPrivate = { allowPrivate: true };

void test("measures per-phase timings that add up to the total", async () => {
  const result = await probeHttp(input("/slow", { keyword: "sonde" }), allowPrivate);

  assert.equal(result.status, "up");
  assert.equal(result.statusCode, 200);
  assert.ok(result.ttfbMs >= DELAY_MS - 10, `ttfb ${String(result.ttfbMs)}`);
  assert.ok(result.dnsMs >= 0 && result.connectMs >= 0);
  assert.equal(result.tlsMs, 0);
  assert.equal(result.tlsExpiryDays, -1);
  assert.equal(result.tlsExpiresAt, null);
  assert.ok(result.responseTimeMs >= result.dnsMs + result.connectMs + result.ttfbMs - 2, JSON.stringify(result));
});

void test("reports status and keyword mismatches as down", async () => {
  assert.equal((await probeHttp(input("/error"), allowPrivate)).errorCode, "status_mismatch");
  assert.equal((await probeHttp(input("/error", { expectedStatusCodes: "500" }), allowPrivate)).status, "up");
  assert.equal((await probeHttp(input("/ok", { keyword: "missing" }), allowPrivate)).errorCode, "keyword_mismatch");
});

void test("follows redirects", async () => {
  const result = await probeHttp(input("/redirect"), allowPrivate);

  assert.equal(result.status, "up");
  assert.equal(result.statusCode, 200);
});

void test("stops at a redirect the monitor expects, or when out of redirects", async () => {
  assert.equal((await probeHttp(input("/redirect", { expectedStatusCodes: "302" }), allowPrivate)).status, "up");

  const result = await probeHttp(input("/redirect"), { allowPrivate: true, maxRedirects: 0 });

  assert.equal(result.statusCode, 302);
  assert.equal(result.errorCode, "status_mismatch");
});

void test("custom headers follow same-origin redirects only", async () => {
  const withSecret = (path: string) => input(path, { headers: { authorization: "Bearer s3cret" }, keyword: "s3cret" });

  assert.equal((await probeHttp(withSecret("/to-self"), allowPrivate)).status, "up");
  assert.equal((await probeHttp(withSecret("/to-other-origin"), allowPrivate)).errorCode, "keyword_mismatch");
});

void test("a redirect that drops the body drops its headers too", async () => {
  // A content-length kept on the bodyless GET would leave the server waiting for a body until the timeout.
  const result = await probeHttp(input("/see-other", { method: "POST", body: "x", headers: { "content-length": "1" } }), allowPrivate);

  assert.equal(result.status, "up");
});

void test("times out at timeoutMs", async () => {
  const started = performance.now();
  const result = await probeHttp(input("/hang", { timeoutMs: 200 }), allowPrivate);

  assert.equal(result.errorCode, "timeout");
  assert.ok(performance.now() - started < 1000);
});

void test("refuses loopback targets unless private probes are allowed", async () => {
  const result = await probeHttp(input("/ok"), { allowPrivate: false });

  assert.equal(result.status, "down");
  assert.equal(result.errorCode, "ssrf_blocked");
});

void test("matches status code lists and ranges", () => {
  assert.equal(matchesStatusCodes(204, "200-299"), true);
  assert.equal(matchesStatusCodes(301, "200-299, 301"), true);
  assert.equal(matchesStatusCodes(404, "200-299,301"), false);
});
