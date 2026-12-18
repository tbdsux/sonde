// Shared by the oRPC monitor procedures and the monitor form. Client-safe: Zod only.
import { z } from "zod";

export const MONITOR_TYPES = ["http", "tcp", "heartbeat", "group"] as const;
export const HTTP_METHODS = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;

// "Name: value" per line; the name is an RFC 9110 token.
const HEADER_LINE = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+:.*$/;
const STATUS_CODES = /^\d{3}(-\d{3})?(\s*,\s*\d{3}(-\d{3})?)*$/;
// Up to 5 day counts, e.g. "14, 7"; empty turns SSL expiry alerts off.
const THRESHOLD_DAYS = /^([1-9]\d{0,2}(\s*,\s*[1-9]\d{0,2}){0,4})?$/;

function isHttpUrl(value: string) {
  return URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol);
}

// "host:port", e.g. db.example.com:5432 or [2001:db8::1]:22, and nothing else: credentials, a path or a fragment
// ("10.0.0.1:80#@trusted.example:443") would make the stored text name another target than the one probed.
function isHostPort(value: string) {
  if (!URL.canParse(`tcp://${value}`)) {
    return false;
  }

  const url = new URL(`tcp://${value}`);

  return url.host === value && Number(url.port) > 0 && /^(\[[\da-f:.]+\]|[\w.-]+)$/i.test(url.hostname);
}

export function parseHeaderLines(headers: string) {
  return Object.fromEntries(
    headers
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .map((line) => {
        const colon = line.indexOf(":");

        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}

// "14, 7" -> [14, 7], deduplicated, largest first.
export function parseThresholdDays(value: string) {
  const days = value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map(Number);

  return [...new Set(days)].sort((a, b) => b - a);
}

export const monitorInputSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a name").max(100),
    type: z.enum(MONITOR_TYPES),
    targetUrl: z.string().trim().max(2048),
    method: z.enum(HTTP_METHODS),
    headers: z.string().max(8192),
    body: z.string().max(65_536),
    expectedStatusCodes: z.string().trim().regex(STATUS_CODES, "Use codes and ranges, e.g. 200-299,301"),
    keyword: z.string().max(200),
    intervalSeconds: z.number("Enter a number").int().min(1, "At least 1 second").max(86_400, "At most 1 day"),
    timeoutMs: z.number("Enter a number").int().min(1000, "At least 1000 ms").max(60_000, "At most 60000 ms"),
    tags: z.array(z.string().trim().min(1).max(32)).max(20),
    // Extra checks after a failure before the monitor counts as down.
    retryCount: z.number("Enter a number").int().min(0, "At least 0").max(10, "At most 10"),
    sslAlertThresholdDays: z.string().trim().regex(THRESHOLD_DAYS, "Use up to 5 day counts, e.g. 14, 7"),
    // A monitor's alert channels. Ignored for resources: they alert their monitor's.
    channelIds: z.array(z.uuid()).max(50),
    // The monitor (a "group" row) a resource belongs to. Ignored for monitors: they don't nest.
    parentId: z.uuid().nullable(),
  })
  .superRefine((input, ctx) => {
    if (input.type !== "group" && input.parentId === null) {
      ctx.addIssue({ code: "custom", path: ["parentId"], message: "Add resources from their monitor's page" });
    }

    // The heartbeat sweep runs once a minute, so shorter expected pings would only flap.
    if (input.type === "heartbeat" && input.intervalSeconds < 30) {
      ctx.addIssue({ code: "custom", path: ["intervalSeconds"], message: "Heartbeats need at least 30 seconds" });
    }

    if (input.type === "http" && !isHttpUrl(input.targetUrl)) {
      ctx.addIssue({ code: "custom", path: ["targetUrl"], message: "Enter an http:// or https:// URL" });
    }

    if (input.type === "tcp" && !isHostPort(input.targetUrl)) {
      ctx.addIssue({ code: "custom", path: ["targetUrl"], message: "Enter host:port, e.g. db.example.com:5432" });
    }

    if (input.type === "http" && input.headers.split("\n").some((line) => line.trim() !== "" && !HEADER_LINE.test(line.trim()))) {
      ctx.addIssue({ code: "custom", path: ["headers"], message: "One header per line, as Name: value" });
    }

    // A HEAD response has no body, so the keyword check would fail every time.
    if (input.type === "http" && input.method === "HEAD" && input.keyword !== "") {
      ctx.addIssue({ code: "custom", path: ["keyword"], message: "HEAD responses have no body: use GET, or clear the keyword" });
    }
  });

export type MonitorInput = z.infer<typeof monitorInputSchema>;
