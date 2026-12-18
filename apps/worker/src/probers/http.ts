// Native node:http/https prober: per-phase timings, TLS expiry, capped body, re-validated redirects.
import type { LookupAddress } from "node:dns";
import http from "node:http";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import { TLSSocket } from "node:tls";
import type { ProbeResult } from "./probe-result";
import { elapsedSince, failedProbe, withDeadline } from "./probe-result";
import { pinnedLookup, resolveTarget } from "./ssrf-guard";

const MAX_REDIRECTS = 5;
// Headers that describe a body: dropped with the body when a redirect turns the request into a GET.
const BODY_HEADERS = new Set(["content-length", "content-type", "content-encoding", "transfer-encoding"]);
const MAX_BODY_BYTES = 1024 * 1024;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);
const DAY_MS = 86_400_000;

export interface HttpProbeInput {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
  // e.g. "200-299,301"
  expectedStatusCodes: string;
  keyword: string | null;
  timeoutMs: number;
}

export function matchesStatusCodes(statusCode: number, spec: string) {
  return spec.split(",").some((part) => {
    const [from = "", to = from] = part.trim().split("-");

    return statusCode >= Number(from) && statusCode <= Number(to);
  });
}

interface Hop {
  response: IncomingMessage;
  dnsMs: number;
  connectMs: number;
  tlsMs: number;
  ttfbMs: number;
  tlsExpiryDays: number;
  tlsExpiresAt: Date | null;
}

interface HopRequest {
  method: string;
  headers: Record<string, string>;
  body: string | null;
}

// One request against an address the SSRF guard already approved. Timings are durations of each phase.
async function requestOnce(url: URL, { method, headers, body }: HopRequest, target: LookupAddress, signal: AbortSignal) {
  const marks = { start: performance.now(), connect: 0, tls: 0, tlsExpiryDays: -1, tlsExpiresAt: null as Date | null };
  const request = (url.protocol === "https:" ? https : http).request(url, {
    method,
    headers: { "user-agent": "Sonde uptime monitor", ...headers },
    lookup: pinnedLookup(target),
    // A fresh connection every time, so connect and TLS are measured instead of reused.
    agent: false,
    signal,
  });

  request.once("socket", (socket) => {
    socket.once("connect", () => {
      marks.connect = performance.now();
    });
    socket.once("secureConnect", () => {
      marks.tls = performance.now();

      const validTo = socket instanceof TLSSocket ? socket.getPeerCertificate().valid_to : undefined;

      marks.tlsExpiresAt = validTo ? new Date(validTo) : null;
      marks.tlsExpiryDays = marks.tlsExpiresAt ? Math.floor((marks.tlsExpiresAt.getTime() - Date.now()) / DAY_MS) : -1;
    });
  });

  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    request.once("response", resolve);
    request.once("error", reject);
    request.end(body ?? undefined);
  });
  const firstByte = performance.now();
  const requestSent = marks.tls || marks.connect;

  return {
    request,
    hop: {
      response,
      dnsMs: 0,
      connectMs: Math.round(marks.connect - marks.start),
      tlsMs: marks.tls ? Math.round(marks.tls - marks.connect) : 0,
      ttfbMs: Math.round(firstByte - requestSent),
      tlsExpiryDays: marks.tlsExpiryDays,
      tlsExpiresAt: marks.tlsExpiresAt,
    } satisfies Hop,
  };
}

// Browsers turn these into GETs; 307/308 keep the method and body. Custom headers often carry credentials, so like
// Authorization in browsers they only go to the configured origin (an https -> http downgrade is another origin).
function redirectedRequest(statusCode: number, hop: HopRequest, from: URL, to: URL): HopRequest {
  const toGet = statusCode === 303 || ((statusCode === 301 || statusCode === 302) && hop.method === "POST");
  const headers = Object.fromEntries(
    Object.entries(to.origin === from.origin ? hop.headers : {}).filter(([name]) => !(toGet && BODY_HEADERS.has(name.toLowerCase()))),
  );

  return toGet ? { method: "GET", headers, body: null } : { ...hop, headers };
}

async function readCapped(response: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;

  for await (const chunk of response as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    size += chunk.length;

    // Leaving the loop destroys the stream.
    if (size >= MAX_BODY_BYTES) {
      break;
    }
  }

  return Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES).toString("utf8");
}

// `maxRedirects: 0` makes a redirect the final response (alert delivery must not lose its POST body to one).
export async function probeHttp(
  input: HttpProbeInput,
  { allowPrivate, maxRedirects = MAX_REDIRECTS }: { allowPrivate: boolean; maxRedirects?: number },
): Promise<ProbeResult> {
  const deadline = AbortSignal.timeout(input.timeoutMs);
  const start = performance.now();
  let url = new URL(input.url);
  let outgoing: HopRequest = { method: input.method, headers: input.headers, body: input.body };
  let request: http.ClientRequest | undefined;

  try {
    for (let redirects = 0; ; redirects += 1) {
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error(`Refusing to follow a redirect to ${url.protocol}`);
      }

      const dnsStart = performance.now();
      const target = await withDeadline(resolveTarget(url.hostname, allowPrivate), deadline);
      const dnsMs = elapsedSince(dnsStart);
      const once = await requestOnce(url, outgoing, target, deadline);

      request = once.request;

      const { response, ...timings } = once.hop;
      const statusCode = response.statusCode ?? 0;
      const location = response.headers.location;

      // Out of redirects, or the monitor expects this very status (e.g. "301"): this response is the answer.
      if (REDIRECT_CODES.has(statusCode) && location && redirects < maxRedirects && !matchesStatusCodes(statusCode, input.expectedStatusCodes)) {
        response.resume();
        request.destroy();

        const next = new URL(location, url);

        outgoing = redirectedRequest(statusCode, outgoing, url, next);
        url = next;

        continue;
      }

      const text = await readCapped(response);
      const result = { ...timings, dnsMs, statusCode, responseTimeMs: elapsedSince(start) };

      if (!matchesStatusCodes(statusCode, input.expectedStatusCodes)) {
        return { ...result, status: "down", errorCode: "status_mismatch", errorMessage: `Expected ${input.expectedStatusCodes}, got ${String(statusCode)}` };
      }

      if (input.keyword && !text.includes(input.keyword)) {
        return { ...result, status: "down", errorCode: "keyword_mismatch", errorMessage: `Body does not contain "${input.keyword}"` };
      }

      return { ...result, status: "up", errorCode: "", errorMessage: "" };
    }
  } catch (error) {
    return failedProbe(error, start, deadline);
  } finally {
    request?.destroy();
  }
}
