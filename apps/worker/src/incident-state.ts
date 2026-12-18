// Pure state transitions for checks and SSL warnings. The DB side is in incident-engine.ts.
import type { monitors } from "@sonde/db";

type Monitor = typeof monitors.$inferSelect;

export type CheckAction = "none" | "retry" | "open_incident" | "resolve_incident";

// retry_count extra checks confirm a failure: with the default 2, the third failure in a row marks the monitor down.
export function nextState(
  monitor: Pick<Monitor, "status" | "consecutiveFailures" | "retryCount">,
  outcome: "up" | "down",
): { status: Monitor["status"]; consecutiveFailures: number; action: CheckAction } {
  if (outcome === "up") {
    // Not only from down: a monitor paused while down comes back as pending with its incident still open.
    return { status: "up", consecutiveFailures: 0, action: monitor.status === "up" ? "none" : "resolve_incident" };
  }

  const consecutiveFailures = monitor.consecutiveFailures + 1;

  if (monitor.status === "down") {
    return { status: "down", consecutiveFailures, action: "none" };
  }

  if (consecutiveFailures <= monitor.retryCount) {
    return { status: monitor.status, consecutiveFailures, action: "retry" };
  }

  return { status: "down", consecutiveFailures, action: "open_incident" };
}

// A date read on this check wins. A failed handshake reads none, so an https target keeps its last one (an expired
// certificate stays expired); anything else has no certificate.
export function nextSslExpiresAt(targetUrl: string, readNow: Date | null, stored: Date | null) {
  return readNow ?? (targetUrl.startsWith("https:") ? stored : null);
}

// Which threshold to warn at now (alertAt) and what to remember for the next check (lastAlerted).
export function sslAlertDecision(thresholds: number[], lastAlerted: number | null, daysLeft: number) {
  // Days left only shrink for one certificate, so more days than the last warning means it was renewed.
  const current = lastAlerted !== null && daysLeft > lastAlerted ? null : lastAlerted;
  const reached = thresholds.filter((days) => daysLeft <= days);
  const tightest = reached.length > 0 ? Math.min(...reached) : null;
  const alertAt = tightest !== null && (current === null || tightest < current) ? tightest : null;

  return { alertAt, lastAlerted: alertAt ?? current };
}
