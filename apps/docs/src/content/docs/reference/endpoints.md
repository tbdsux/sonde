---
title: HTTP endpoints
description: The heartbeat, badge and health endpoints, and the internal API.
sidebar:
  order: 3
---

## Heartbeat ping

```
GET | POST | HEAD /api/heartbeat/<token>
```

Marks a [heartbeat resource](/guides/monitors/#heartbeat-resources) as alive. No body or headers needed.

| Status | Body | When |
| :-- | :-- | :-- |
| `200` | `OK` | The ping was recorded. |
| `404` | `Unknown heartbeat token` | No heartbeat monitor has this token. |
| `429` | `Too many requests` | More than 60 pings a minute for this token (or nginx's per-IP limit). |

A ping to a paused monitor still returns `200`.

## Badges

```
GET /api/badge/<monitor-id>/status
GET /api/badge/<monitor-id>/uptime?range=30d
GET /api/badge/<monitor-id>/response
GET /api/badge/<monitor-id>/cert
```

An SVG image of a monitor's status, uptime, 24-hour average response time or days until its certificate expires, for
monitors with [badges](/guides/monitors/#badges) turned on. No sign-in needed. Optional query parameters:

| Parameter | Values | Default |
| :-- | :-- | :-- |
| `range` | `24h`, `7d`, `30d` or `90d`; uptime only | `30d` |
| `label` | The left-hand text, up to 64 characters | `status`, `<range> uptime`, `response time` or `certificate` |
| `style` | `flat`, `flat-square` or `for-the-badge` | `flat` |
| `color` | The right-hand color: 3 or 6 hex digits, or a [color name](/guides/monitors/#badges) | Set by the value |
| `labelColor` | The left-hand color, in the same form | `555` |
| `upMessage`, `downMessage`, `pausedMessage`, `pendingMessage` | Status only: the text for that status, up to 64 characters | The status |
| `upColor`, `downColor`, `pausedColor`, `pendingColor` | Status only: the color for that status; beats `color` | `color` |

Errors are badges too, so an embed shows what went wrong rather than a broken image:

| Status | Badge says | When |
| :-- | :-- | :-- |
| `200` | The status, uptime, response time or days left | |
| `400` | `invalid` | Not a monitor id, an unknown badge type, or a bad parameter. |
| `404` | `not found` | No such monitor, or its badges are off. |
| `429` | `too many requests` | More than 120 badge requests a minute from one address (`X-Real-IP`). |
| `503` | `unavailable` | Uptime and response time only: ClickHouse didn't answer. |

Responses carry `Cache-Control: public, max-age=60`, so browsers and image proxies such as GitHub's show a change
within a minute or two.

## Dashboard health

```
GET /api/health
```

Used by the Docker health check. No sign-in needed.

```json
{ "status": "ok", "postgres": true, "clickhouse": true }
```

Returns `200` when both databases answer, otherwise `503` with `"status": "unhealthy"` and the failing one `false`.

## Worker health

```
GET http://worker:3001/healthz
```

Internal to the Compose network (port `HEALTHZ_PORT`). Returns `200 ok` when the job queue and Postgres answer,
otherwise `503`.

## nginx health

```
GET /nginx-health
```

Returns `200 ok` from nginx itself, without touching the dashboard.

## Internal API

The dashboard talks to its server over oRPC at `/api/rpc/*`. It needs a session cookie and is not a stable public
API: procedures can change between versions.
