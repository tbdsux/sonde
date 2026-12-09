---
title: HTTP endpoints
description: The heartbeat and health endpoints, and the internal API.
sidebar:
  order: 3
---

## Heartbeat ping

```
GET | POST | HEAD /api/heartbeat/<token>
```

Marks a [heartbeat monitor](/guides/monitors/#heartbeat-monitors) as alive. No body or headers needed.

| Status | Body | When |
| :-- | :-- | :-- |
| `200` | `OK` | The ping was recorded. |
| `404` | `Unknown heartbeat token` | No heartbeat monitor has this token. |
| `429` | `Too many requests` | More than 60 pings a minute for this token (or nginx's per-IP limit). |

A ping to a paused monitor still returns `200`.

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
