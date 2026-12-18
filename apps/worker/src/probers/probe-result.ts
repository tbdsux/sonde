import type { MonitorCheckRow } from "@sonde/clickhouse";
import { SsrfBlockedError } from "./ssrf-guard";

// Probes never report "degraded"; that status is left for later use.
// tlsExpiresAt is the certificate's own date, which tlsExpiryDays rounds down; null without a handshake.
export type ProbeResult = Omit<MonitorCheckRow, "monitorId" | "checkedAt" | "checkType" | "status"> & {
  status: "up" | "down";
  tlsExpiresAt: Date | null;
};

export const NO_TIMINGS = { dnsMs: 0, connectMs: 0, tlsMs: 0, ttfbMs: 0, tlsExpiryDays: -1, tlsExpiresAt: null };

export function elapsedSince(start: number) {
  return Math.max(0, Math.round(performance.now() - start));
}

// Rejects with the signal's reason once it aborts. The underlying work (e.g. getaddrinfo) can't be cancelled.
export function withDeadline<T>(promise: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(signal.reason as Error);
    };

    // Settle handlers go on first: a promise left without them would reject unhandled and crash the worker.
    void promise.then(resolve, reject).finally(() => {
      signal.removeEventListener("abort", onAbort);
    });

    if (signal.aborted) {
      onAbort();

      return;
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function errorCodeOf(error: unknown, deadline: AbortSignal) {
  if (error instanceof SsrfBlockedError) {
    return "ssrf_blocked";
  }

  if (deadline.aborted) {
    return "timeout";
  }

  const code = (error as NodeJS.ErrnoException | undefined)?.code ?? "";

  if (["ENOTFOUND", "EAI_AGAIN", "EAI_NONAME", "EAI_NODATA", "EAI_FAIL"].includes(code)) {
    return "dns_error";
  }

  return /CERT|TLS|SSL/.test(code) ? "tls_error" : "connection_error";
}

export function failedProbe(error: unknown, start: number, deadline: AbortSignal): ProbeResult {
  const errorCode = errorCodeOf(error, deadline);

  return {
    ...NO_TIMINGS,
    status: "down",
    statusCode: 0,
    responseTimeMs: elapsedSince(start),
    errorCode,
    errorMessage: errorCode === "timeout" ? "Timed out" : error instanceof Error ? error.message : String(error),
  };
}
