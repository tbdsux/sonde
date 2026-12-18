---
title: Introduction
description: What Sonde is, what it is made of and how a check turns into an alert.
sidebar:
  order: 1
---

Sonde is a self-hosted uptime monitor. It checks your websites, APIs and servers, opens an incident when one goes
down, alerts you, and can publish a public status page for your users.

## What it does

- **Monitors**: each one checks its resources: HTTP(S) requests, TCP connections and heartbeats that your cron jobs ping.
- **Incidents**: opened when a monitor goes down, resolved automatically when it comes back.
- **Alerts**: Webhook, Discord, Telegram and SMTP email channels, linked per monitor.
- **SSL expiry warnings**: alerts a set number of days before an HTTPS certificate expires.
- **Status pages**: public pages at `/status/<slug>` built from the monitors you choose.
- **Badges**: status, uptime, response time and certificate images of a monitor to embed in a README or website,
  opt-in per monitor.
- **Analytics**: uptime, response times and check logs for the last 24 hours, 7, 30 or 90 days.

## Building blocks

| Service | What it does |
| :-- | :-- |
| **Dashboard** (`apps/web`) | The web app: dashboard UI, its API, public status pages and the heartbeat endpoint. |
| **Worker** (`apps/worker`) | Background jobs: schedules and runs checks, opens and resolves incidents, delivers alerts. |
| **Postgres** | Two databases: `sonde_app` (users, monitors, incidents, channels, status pages) and `sonde_queue` (the job queue). |
| **ClickHouse** | `sonde_analytics`: one row per check, for uptime and latency charts. |
| **nginx** | The only published service in production. Proxies to the dashboard and rate-limits login and heartbeats. |

## How a check becomes an alert

1. Every second, the worker's dispatcher picks the monitors whose next check is due and queues one check each.
2. A check worker probes the target over HTTP or TCP. Up to 25 checks run at once per worker.
3. The result goes to the incident engine. A failure is re-checked a few seconds later, up to the monitor's retry
   count. If it still fails, the monitor goes **down** and an incident opens.
4. An alert job goes out to every enabled channel linked to that monitor. Failed deliveries are retried with backoff.
5. The check result is written to ClickHouse for the charts. This happens last, so a slow ClickHouse never delays
   an alert.

When the next check passes, the monitor goes back **up**, the incident is resolved and a recovery alert is sent.

## Monitor statuses

| Status | Meaning |
| :-- | :-- |
| `pending` | New, or resumed after a pause, and not checked yet. |
| `up` | The last check passed. |
| `down` | Failed more times in a row than its retry count allows. An incident is open. |
| `paused` | Not checked until you resume it. |

## Next steps

- [Install Sonde](/self-hosting/installation/) with Docker Compose.
- [First steps](/start-here/first-steps/): create the admin account, a channel, a monitor and a status page.
