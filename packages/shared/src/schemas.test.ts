import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EMPTY_CHANNEL,
  EMPTY_STATUS_PAGE,
  channelInputSchema,
  formatDuration,
  monitorInputSchema,
  parseThresholdDays,
  statusPageInputSchema,
  toChannelConfig,
} from ".";

void test("parseThresholdDays dedupes and sorts largest first; empty means off", () => {
  assert.deepEqual(parseThresholdDays("7, 14,7"), [14, 7]);
  assert.deepEqual(parseThresholdDays(""), []);
});

const base = {
  name: "api",
  type: "http",
  targetUrl: "https://example.com",
  method: "GET",
  headers: "",
  body: "",
  expectedStatusCodes: "200-299",
  keyword: "",
  intervalSeconds: 60,
  timeoutMs: 5000,
  tags: [],
  retryCount: 2,
  channelIds: [],
  parentId: "0193a3f0-0000-7000-8000-000000000001",
};

void test("monitor SSL thresholds accept up to 5 positive day counts", () => {
  for (const ok of ["", "14", "14, 7", "30,14,7,3,1"]) {
    assert.ok(monitorInputSchema.safeParse({ ...base, sslAlertThresholdDays: ok }).success, ok);
  }

  for (const bad of ["0", "14,", "a", "1,2,3,4,5,6", "1000"]) {
    assert.ok(!monitorInputSchema.safeParse({ ...base, sslAlertThresholdDays: bad }).success, bad);
  }
});

void test("checks run as often as every second; heartbeats need at least 30s", () => {
  const ok = (input: object) => monitorInputSchema.safeParse({ ...base, sslAlertThresholdDays: "", ...input }).success;

  assert.ok(ok({ intervalSeconds: 1 }));
  assert.ok(!ok({ intervalSeconds: 0 }));
  assert.ok(ok({ type: "tcp", targetUrl: "db.example.com:5432", intervalSeconds: 1 }));
  assert.ok(!ok({ type: "heartbeat", targetUrl: "", intervalSeconds: 10 }));
  assert.ok(ok({ type: "heartbeat", targetUrl: "", intervalSeconds: 30 }));
});

void test("tcp targets are exactly host:port", () => {
  const ok = (targetUrl: string) => monitorInputSchema.safeParse({ ...base, sslAlertThresholdDays: "", type: "tcp", targetUrl }).success;

  for (const good of ["db.example.com:5432", "10.0.0.1:22", "[2001:db8::1]:22", "my_service:6379"]) {
    assert.ok(ok(good), good);
  }

  for (const bad of ["db.example.com", "db.example.com:0", "user:pass@db.example:5432", "127.0.0.1:80#@trusted.example:443", "db:5432/x", "foo$bar:80"]) {
    assert.ok(!ok(bad), bad);
  }
});

void test("resources belong to a monitor; monitors need no target", () => {
  const ok = (input: object) => monitorInputSchema.safeParse({ ...base, sslAlertThresholdDays: "", ...input }).success;

  assert.ok(!ok({ parentId: null }));
  assert.ok(!ok({ parentId: "not-a-uuid" }));
  assert.ok(ok({ type: "group", targetUrl: "", parentId: null }));
});

void test("a keyword needs a response body, so HEAD can't have one", () => {
  const ok = (input: object) => monitorInputSchema.safeParse({ ...base, sslAlertThresholdDays: "", ...input }).success;

  assert.ok(ok({ method: "HEAD" }));
  assert.ok(ok({ method: "GET", keyword: "ok" }));
  assert.ok(!ok({ method: "HEAD", keyword: "ok" }));
});

void test("channel input validates only the chosen type's fields, and the stored config keeps only those", () => {
  const telegram = { ...EMPTY_CHANNEL, name: "ops", type: "telegram" as const, botToken: "123456:AAbbCCddEEffGGhhIIjjKK", chatId: "-1001234" };
  const result = channelInputSchema.safeParse(telegram);

  assert.ok(result.success);
  assert.deepEqual(toChannelConfig(result.data), { botToken: telegram.botToken, chatId: "-1001234" });

  const issues = channelInputSchema.safeParse({ ...EMPTY_CHANNEL, name: "mail", type: "smtp", host: "smtp.example.com", from: "nope", to: "a@example.com, bad" }).error?.issues;

  assert.deepEqual(issues?.map(({ path }) => path.join(".")).sort(), ["from", "to"]);
  assert.ok(!channelInputSchema.safeParse({ ...EMPTY_CHANNEL, name: "d", type: "discord", url: "http://discord.com/x" }).success);
  // An emptied (NaN) SMTP port only matters while the type is smtp, where its field is shown.
  assert.ok(channelInputSchema.safeParse({ ...EMPTY_CHANNEL, name: "w", url: "https://example.com/hook", port: Number.NaN }).success);
  assert.ok(!channelInputSchema.safeParse({ ...EMPTY_CHANNEL, name: "m", type: "smtp", host: "smtp.example.com", from: "a@example.com", to: "b@example.com", port: Number.NaN }).success);
});

void test("formatDuration", () => {
  assert.equal(formatDuration(3723), "1h 2m 3s");
  assert.equal(formatDuration(59), "59s");
  assert.equal(formatDuration(0), "0s");
});

void test("status page slugs are URL-safe and a monitor appears once", () => {
  const monitorId = "0193a3f0-0000-7000-8000-000000000001";
  const ok = (input: object) => statusPageInputSchema.safeParse({ ...EMPTY_STATUS_PAGE, title: "Acme", slug: "acme-status", ...input }).success;

  assert.ok(ok({}));
  assert.ok(!ok({ slug: "Acme" }));
  assert.ok(!ok({ slug: "acme--status" }));
  assert.ok(!ok({ slug: "../admin" }));
  assert.ok(ok({ monitors: [{ monitorId, displayName: "API" }] }));
  assert.ok(!ok({ monitors: [{ monitorId, displayName: "" }] }));
  assert.ok(!ok({ monitors: [{ monitorId, displayName: "API" }, { monitorId, displayName: "API 2" }] }));
});
