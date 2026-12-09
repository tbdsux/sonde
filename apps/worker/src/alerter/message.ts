// The channel-neutral alert every channel formats from. Pure: the consumer loads the rows.
import type { incidents, monitors } from "@sonde/db";
import { formatDuration } from "@sonde/shared";

export type AlertEvent = "incident_opened" | "incident_resolved" | "ssl_expiry" | "test";

export interface AlertMessage {
  event: AlertEvent;
  title: string;
  text: string;
  monitor: { id: string; name: string; target: string } | null;
  incidentId: string | null;
  occurredAt: Date;
}

type Monitor = typeof monitors.$inferSelect;
type Incident = typeof incidents.$inferSelect;

function monitorSummary(monitor: Monitor) {
  return { id: monitor.id, name: monitor.name, target: monitor.targetUrl ?? "heartbeat" };
}

export function incidentMessage(event: "incident_opened" | "incident_resolved", incident: Incident, monitor: Monitor): AlertMessage {
  const summary = monitorSummary(monitor);
  const cause = incident.causeSummary ?? "unknown";

  if (event === "incident_opened") {
    return {
      event,
      title: `${monitor.name} is down`,
      text: `Cause: ${cause}\nTarget: ${summary.target}\nSince: ${incident.startedAt.toISOString()}`,
      monitor: summary,
      incidentId: incident.id,
      occurredAt: incident.startedAt,
    };
  }

  return {
    event,
    title: `${monitor.name} is back up`,
    text: `Down for ${formatDuration(incident.durationSeconds ?? 0)}\nTarget: ${summary.target}\nCause was: ${cause}`,
    monitor: summary,
    incidentId: incident.id,
    occurredAt: incident.resolvedAt ?? new Date(),
  };
}

export function sslExpiryMessage(monitor: Monitor, daysLeft: number): AlertMessage {
  const summary = monitorSummary(monitor);

  return {
    event: "ssl_expiry",
    title: `Certificate for ${monitor.name} expires in ${String(daysLeft)} days`,
    text: `Target: ${summary.target}\nRenew the TLS certificate before it expires.`,
    monitor: summary,
    incidentId: null,
    occurredAt: new Date(),
  };
}

export function testMessage(channelName: string): AlertMessage {
  return {
    event: "test",
    title: "Test alert from Sonde",
    text: `If you can read this, the "${channelName}" channel works.`,
    monitor: null,
    incidentId: null,
    occurredAt: new Date(),
  };
}
