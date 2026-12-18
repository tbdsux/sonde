// Payload formatting per channel, the retry schedule, and delivery against a local HTTP server and a fake SMTP server.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { createServer as createTcpServer } from "node:net";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { sendAlert } from ".";
import { DeliveryError, MAX_ATTEMPTS, retryDelaySeconds } from "./delivery";
import { discordPayload, sendDiscord } from "./discord";
import type { AlertMessage } from "./message";
import { incidentMessage, sslExpiryMessage } from "./message";
import { emailPayload } from "./smtp";
import { telegramPayload } from "./telegram";
import { webhookPayload } from "./webhook";

const monitor = {
  id: "0190a000-0000-7000-8000-000000000001",
  name: "API @everyone",
  type: "http" as const,
  targetUrl: "https://api.example.com/health",
} as Parameters<typeof incidentMessage>[2];
const incident = {
  id: "0190a000-0000-7000-8000-000000000002",
  monitorId: monitor.id,
  status: "resolved" as const,
  startedAt: new Date("2026-12-01T10:00:00Z"),
  resolvedAt: new Date("2026-12-01T11:02:03Z"),
  durationSeconds: 3723,
  causeSummary: "Expected 200-299, got 503",
  lastStatusCode: 503,
  acknowledgedBy: null,
  createdAt: new Date("2026-12-01T10:00:00Z"),
};
const opened = incidentMessage("incident_opened", incident, monitor, null);

void test("incident and SSL messages carry the monitor, the cause and the timing", () => {
  assert.equal(opened.title, "API @everyone is down");
  assert.equal(opened.text, "Cause: Expected 200-299, got 503\nTarget: https://api.example.com/health\nSince: 2026-12-01T10:00:00.000Z");

  const resolved = incidentMessage("incident_resolved", incident, monitor, null);

  assert.equal(resolved.title, "API @everyone is back up");
  assert.match(resolved.text, /^Down for 1h 2m 3s\n/);
  assert.deepEqual(resolved.occurredAt, incident.resolvedAt);
  assert.equal(sslExpiryMessage(monitor, null, 7).title, "Certificate for API @everyone expires in 7 days");
});

void test("a resource's alerts name its monitor first", () => {
  assert.equal(incidentMessage("incident_opened", incident, monitor, "Shop").title, "Shop › API @everyone is down");
  assert.equal(incidentMessage("incident_resolved", incident, monitor, "Shop").title, "Shop › API @everyone is back up");
  assert.equal(sslExpiryMessage(monitor, "Shop", 7).title, "Certificate for Shop › API @everyone expires in 7 days");
});

void test("webhook payload is the plain alert as JSON", () => {
  assert.deepEqual(webhookPayload(opened), {
    event: "incident_opened",
    title: opened.title,
    text: opened.text,
    monitor: { id: monitor.id, name: monitor.name, target: monitor.targetUrl },
    incidentId: incident.id,
    occurredAt: "2026-12-01T10:00:00.000Z",
  });
});

void test("discord payload is one embed, with mentions disabled and limits applied", () => {
  const long: AlertMessage = { ...opened, title: "t".repeat(300), text: "d".repeat(5000) };
  const payload = discordPayload(long);
  const [embed] = payload.embeds;

  assert.deepEqual(payload.allowed_mentions, { parse: [] });
  assert.equal(embed?.title.length, 256);
  assert.equal(embed.description.length, 4096);
  assert.equal(embed.color, 0xdc2626);
  assert.equal(embed.timestamp, "2026-12-01T10:00:00.000Z");
});

void test("telegram payload is plain text to the configured chat", () => {
  assert.deepEqual(telegramPayload({ botToken: "123:abc", chatId: "-100200" }, opened), {
    chat_id: "-100200",
    text: `${opened.title}\n\n${opened.text}`,
    link_preview_options: { is_disabled: true },
  });
});

void test("email payload has a tagged subject and the alert text", () => {
  const smtp = { host: "mail", port: 587, secure: false, username: "", password: "", from: "sonde@example.com", to: "a@example.com, b@example.com" };
  const mail = emailPayload(smtp, opened);

  assert.equal(mail.subject, "[Sonde] API @everyone is down");
  assert.equal(mail.to, "a@example.com, b@example.com");
  assert.ok(mail.text.startsWith(opened.text));
});

void test("retries back off exponentially and stop after the last attempt or a permanent error", () => {
  const transient = new DeliveryError("503", false);

  assert.deepEqual(
    [1, 2, 3, 4, 5].map((attempt) => retryDelaySeconds(attempt, transient)),
    [30, 60, 120, 240, null],
  );
  assert.equal(MAX_ATTEMPTS, 5);
  assert.equal(retryDelaySeconds(1, new DeliveryError("401", true)), null);
  assert.equal(retryDelaySeconds(1, new Error("boom")), 30);
});

// --- delivery against local fakes ---

const received: { path: string; body: unknown }[] = [];
const http = createServer((request: IncomingMessage, response) => {
  let body = "";

  request.on("data", (chunk: Buffer) => (body += chunk.toString()));
  request.on("end", () => {
    received.push({ path: request.url ?? "", body: JSON.parse(body) as unknown });
    response.writeHead(Number(request.url?.slice(1) ?? 200)).end();
  });
});
const mails: string[] = [];
// Just enough SMTP for nodemailer: no STARTTLS, no AUTH.
const smtp = createTcpServer((socket) => {
  let inData = false;
  let data = "";

  socket.write("220 fake ESMTP\r\n");
  socket.on("data", (chunk: Buffer) => {
    for (const line of chunk.toString().split("\r\n").filter((part, index, all) => part !== "" || index < all.length - 1)) {
      if (inData) {
        if (line === ".") {
          inData = false;
          mails.push(data);
          socket.write("250 queued\r\n");
        } else {
          data += `${line}\n`;
        }

        continue;
      }

      const command = line.slice(0, 4).toUpperCase();

      socket.write(command === "EHLO" ? "250 fake\r\n" : command === "DATA" ? "354 go\r\n" : command === "QUIT" ? "221 bye\r\n" : "250 ok\r\n");
      inData = command === "DATA";
    }
  });
});
let httpBase = "";
let smtpPort = 0;

before(async () => {
  http.listen(0, "127.0.0.1");
  smtp.listen(0, "127.0.0.1");
  await Promise.all([once(http, "listening"), once(smtp, "listening")]);
  httpBase = `http://127.0.0.1:${String((http.address() as AddressInfo).port)}`;
  smtpPort = (smtp.address() as AddressInfo).port;
});

after(() => {
  http.closeAllConnections();
  http.close();
  smtp.close();
});

const allowPrivate = { allowPrivate: true };

void test("webhook delivery POSTs the payload; 4xx is permanent, 5xx and 429 are retryable", async () => {
  await sendAlert("webhook", { url: `${httpBase}/204` }, opened, allowPrivate);
  assert.deepEqual(received.at(-1), { path: "/204", body: webhookPayload(opened) });

  const failure = async (status: number) =>
    sendAlert("webhook", { url: `${httpBase}/${String(status)}` }, opened, allowPrivate).then(
      () => assert.fail("expected a delivery error"),
      (error: unknown) => error as DeliveryError,
    );

  assert.equal((await failure(404)).permanent, true);
  assert.equal((await failure(503)).permanent, false);
  assert.equal((await failure(429)).permanent, false);
});

// Called directly: a discord config must be https, and the local server is plain http.
void test("discord delivery sends the embed payload", async () => {
  await sendDiscord({ url: `${httpBase}/204` }, opened, true);
  assert.deepEqual(received.at(-1)?.body, discordPayload(opened));
});

void test("outbound alert URLs go through the SSRF guard", async () => {
  const error = await sendAlert("webhook", { url: `${httpBase}/200` }, opened, { allowPrivate: false }).then(
    () => assert.fail("expected the SSRF guard to block loopback"),
    (failure: unknown) => failure as DeliveryError,
  );

  assert.equal(error.permanent, true);
  assert.match(error.message, /^ssrf_blocked: /);
});

void test("a config that doesn't match the channel type is rejected before sending", async () => {
  await assert.rejects(sendAlert("telegram", { url: `${httpBase}/200` }, opened, allowPrivate));
});

void test("SMTP delivery sends the formatted mail", async () => {
  const config = { host: "127.0.0.1", port: smtpPort, secure: false, username: "", password: "", from: "sonde@example.com", to: "ops@example.com" };

  await sendAlert("smtp", config, opened, allowPrivate);

  const [mail] = mails;

  assert.ok(mail);
  assert.match(mail, /^Subject: \[Sonde\] API @everyone is down$/m);
  assert.match(mail, /^To: ops@example\.com$/m);
  assert.match(mail, /Cause: Expected 200-299, got 503/);
});
