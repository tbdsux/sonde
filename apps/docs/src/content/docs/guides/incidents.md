---
title: Incidents
description: When incidents open and resolve, acknowledging them, and the incident timeline.
sidebar:
  order: 3
---

An incident is a stretch of downtime of one monitor. Sonde opens and resolves incidents by itself; you can
acknowledge them to show someone is on it.

## Lifecycle

```
open ──(admin acknowledges)──▶ acknowledged
  │                                 │
  └──────(monitor recovers)─────────┴──▶ resolved
```

- **Opened** when a monitor goes down: its check failed more times in a row than its
  [retry count](/guides/monitors/#retries) allows, or a heartbeat ping is overdue past its grace period. A down
  alert goes out to its monitor's channels.
- **Acknowledged** when an admin presses **Acknowledge** on an open incident. This records who did it on the
  timeline. It doesn't silence anything: Sonde only alerts when an incident opens and when it resolves.
- **Resolved** automatically when the monitor passes a check again (or a heartbeat ping arrives). A recovery alert
  with the downtime goes out.

A resource has at most one unresolved incident at a time. Monitors have no incidents of their own: the
**Incidents** tab of a monitor's page lists its resources' incidents.

## What an incident records

| Field | |
| :-- | :-- |
| Monitor | The monitor that went down. |
| Cause | The error of the check that opened it, e.g. `Expected 200-299, got 503` or `No ping received yet`. |
| Started, Resolved, Duration | When it began and ended. |
| Acknowledged by | The admin who acknowledged it, if anyone. |
| Timeline | Opened, every alert delivered (channel and type), acknowledged, resolved. |

## Where to find them

- **Incidents** lists the 100 most recent incidents across all monitors.
- The **Incidents** tab of a monitor's page lists its own incidents.
- [Status pages](/guides/status-pages/) show incident times for the monitors on them, never the cause.
