// Delivery errors, the retry schedule, and SSRF-guarded JSON POSTs shared by the HTTP channels.
import { probeHttp } from "../probers/http";

export class DeliveryError extends Error {
  constructor(
    message: string,
    // Retrying can't help: a rejected token, a deleted webhook, a blocked address.
    readonly permanent: boolean,
  ) {
    super(message);
  }
}

export const MAX_ATTEMPTS = 5;
const FIRST_RETRY_SECONDS = 30;

// Exponential backoff: 30s, 60s, 120s, 240s after attempts 1-4, then give up (null). Permanent errors stop at once.
export function retryDelaySeconds(attempt: number, error: unknown) {
  if (attempt >= MAX_ATTEMPTS || (error instanceof DeliveryError && error.permanent)) {
    return null;
  }

  return FIRST_RETRY_SECONDS * 2 ** (attempt - 1);
}

const TIMEOUT_MS = 10_000;

// Goes through the prober, which brings the SSRF guard, the timeout and the 1 MB response cap.
export async function postJson(url: string, payload: unknown, allowPrivate: boolean) {
  const result = await probeHttp(
    {
      url,
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      expectedStatusCodes: "200-299",
      keyword: null,
      timeoutMs: TIMEOUT_MS,
    },
    // A followed 301/302/303 would turn the POST into a bodyless GET and report the alert as sent.
    { allowPrivate, maxRedirects: 0 },
  );

  if (result.status === "up") {
    return;
  }

  const { statusCode, errorCode } = result;
  // A 3xx (moved webhook) or 4xx means the request itself is wrong, except timeouts (408) and rate limits (429).
  const permanent = errorCode === "ssrf_blocked" || (statusCode >= 300 && statusCode < 500 && statusCode !== 408 && statusCode !== 429);

  throw new DeliveryError(`${errorCode}: ${result.errorMessage}`, permanent);
}
