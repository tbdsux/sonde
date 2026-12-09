---
title: Configuration
description: Every environment variable Sonde reads, with defaults.
sidebar:
  order: 2
---

Sonde is configured with environment variables in `.env`, next to the Compose files. Start from `.env.example`.
Real environment variables win over `.env`.

In production, `docker-compose.yml` builds the database URLs itself from the passwords, so you don't set
`DATABASE_URL`, `QUEUE_DATABASE_URL` or `CLICKHOUSE_URL` there. Those, and the dev port variables, are for local
development only.

## Required in production

| Variable | Description |
| :-- | :-- |
| `POSTGRES_PASSWORD` | Postgres password. URL-safe: `openssl rand -hex 24`. |
| `CLICKHOUSE_PASSWORD` | ClickHouse password. URL-safe: `openssl rand -hex 24`. |
| `APP_URL` | The exact origin users open, e.g. `https://sonde.example.com`. API calls from another origin are rejected, and an `https://` URL makes cookies `Secure`. |
| `APP_ENCRYPTION_KEY` | 32 bytes of hex (`openssl rand -hex 32`). Encrypts monitor headers and channel settings with AES-256-GCM. Changing it makes them unreadable. |

## Optional

| Variable | Default | Description |
| :-- | :-- | :-- |
| `POSTGRES_USER` | `sonde` | Postgres user. |
| `CLICKHOUSE_USER` | `sonde` | ClickHouse user. |
| `ALLOW_PRIVATE_NETWORK_PROBES` | `false` | Allow monitors and alert channels to reach private and loopback addresses. See [Security](/self-hosting/security/#private-addresses-and-ssrf). |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`. `debug` logs every check. |
| `SONDE_HTTP_PORT` | `80` | Host port for nginx HTTP. Add an address to bind only to it, e.g. `127.0.0.1:8081` behind a [host nginx](/self-hosting/operations/#behind-nginx-on-the-same-server). |
| `SONDE_HTTPS_PORT` | `443` | Host port for nginx HTTPS. Same format. |
| `HEALTHZ_PORT` | `3001` | The worker's internal health endpoint. Not published. |

## Local development only

| Variable | Default | Description |
| :-- | :-- | :-- |
| `DATABASE_URL` | `postgres://sonde:sonde@localhost:5432/sonde_app` | App database. |
| `QUEUE_DATABASE_URL` | `postgres://sonde:sonde@localhost:5432/sonde_queue` | Job queue database. |
| `CLICKHOUSE_URL` | `http://localhost:8123` | ClickHouse HTTP endpoint. |
| `CLICKHOUSE_DATABASE` | `sonde_analytics` | ClickHouse database. |
| `POSTGRES_PORT` | `5432` | Host port for Postgres. |
| `CLICKHOUSE_HTTP_PORT` | `8123` | Host port for ClickHouse HTTP. |
| `WEB_PORT` | `3000` | Host port for the dashboard (Vite). |
| `DOCS_PORT` | `4321` | Host port for this docs site. |
| `MAILPIT_UI_PORT` | `8025` | Host port for the Mailpit web UI. |
| `MAILPIT_SMTP_PORT` | `1025` | Host port for Mailpit SMTP. |

See [Local setup](/development/local-setup/) for how these fit together.
