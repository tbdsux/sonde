---
title: Dashboard and analytics
description: The overview dashboard, a monitor's page, time ranges and what each chart shows.
sidebar:
  order: 5
---

Every check result is stored in ClickHouse. The dashboard and each monitor's page turn those results into uptime,
response time and failure charts. Pick the time range at the top of either page.

## Time ranges

| Range | One uptime bar | One response time point |
| :-- | :-- | :-- |
| 24 hours | 1 hour | 15 minutes |
| 7 days | 6 hours | 1 hour |
| 30 days | 1 day | 6 hours |
| 90 days | 1 day | 1 day |

## Dashboard

- **Resources**, **Up**, **Down** and **Average uptime** for the range, counted over resources.
- **Health**: an uptime bar strip per monitor and per resource. A bar shows the share of failed checks in its time slot.
- **Checks**: passed and failed checks over time.
- **Response time (ms)**: average and p95 over time.
- **Slowest resources** by average response time, and **Failures by cause**, grouped by
  [error code](/reference/check-errors/).

## A monitor's page

- Status, target (or ping URL for heartbeats), uptime and its uptime bar strip.
- **Checks** over time.
- **Response time (ms)**: p50, p95 and p99. **Timing breakdown (ms)**: DNS, connect, TLS and time to first byte, for
  HTTP and TCP monitors.
- **Check log**: every check with its time, status, status code, response time and error, 25 to 100 per page.
- **Incidents** of this monitor, and the **status pages** it appears on.

A monitor's page combines its resources: their checks, their response times and their incidents, with a list of the
resources and **Add resource**. The latency charts and check log are on each resource's own page.

## Heartbeats in the charts

A heartbeat has no response time. Each ping is stored as a passing check, and a missed ping as one failed check when
the monitor goes down, so a ping that is a little late but within its grace period doesn't count against uptime.
