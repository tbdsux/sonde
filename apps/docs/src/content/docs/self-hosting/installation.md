---
title: Installation
description: Run Sonde in production with Docker Compose.
sidebar:
  order: 1
---

Sonde ships as one Docker Compose file that runs everything: Postgres, ClickHouse, a one-shot migration job, the
dashboard, the worker and nginx. Only nginx is published.

## Requirements

- A host with Docker Engine and the Compose plugin.
- The Sonde repository on that host (the images are built from it).
- Free ports for nginx: 80 and 443 by default.
- A public URL for Sonde if people outside your network should reach its status pages or heartbeat endpoint.

ClickHouse ships with a low-memory config, so a small VPS is enough for a modest number of monitors.

## 1. Configure

```sh
git clone <your Sonde repository> sonde
cd sonde
cp .env.example .env
```

Set at least these in `.env`:

| Variable | Value |
| :-- | :-- |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24`. Must be URL-safe: it goes into connection URLs as-is. |
| `CLICKHOUSE_PASSWORD` | `openssl rand -hex 24`. Same rule. |
| `APP_ENCRYPTION_KEY` | `openssl rand -hex 32`. **Back it up.** Changing or losing it makes stored headers and channel secrets unreadable. |
| `APP_URL` | The exact public URL, e.g. `https://sonde.example.com`. The API rejects requests from any other origin. |
| `SONDE_HTTP_PORT`, `SONDE_HTTPS_PORT` | Only if 80 or 443 are taken. |

All variables are listed in [Configuration](/self-hosting/configuration/).

## 2. Start

```sh
docker compose up -d --build
```

Startup order:

1. `postgres` and `clickhouse` start and become healthy.
2. `migrate` applies the Postgres and ClickHouse migrations, then exits.
3. `dashboard` and `worker` start.
4. `nginx` starts once the dashboard is healthy.

Check that everything is up:

```sh
docker compose ps
```

## 3. Create the admin account

Open `APP_URL` and create the superadmin on `/setup`. Then follow [First steps](/start-here/first-steps/).

## HTTPS

Pick one:

- **Nothing else uses ports 80 and 443**: the bundled nginx serves HTTPS with a certbot certificate that renews on its
  own. See [Bundled nginx serves HTTPS](/self-hosting/operations/#bundled-nginx-serves-https).
- **A host nginx already serves other sites**: keep it in front. See
  [Behind nginx on the same server](/self-hosting/operations/#behind-nginx-on-the-same-server).
- **Cloudflare Tunnel, a load balancer or another proxy**: point it at `SONDE_HTTP_PORT`. See
  [Behind another proxy](/self-hosting/operations/#behind-another-proxy).

Either way, set `APP_URL` to the `https://` URL. That also makes the session cookie `Secure`.

## Monitoring your LAN

By default Sonde refuses to probe private addresses (`10.x`, `192.168.x`, `localhost` and so on). For a homelab, or
to alert through a webhook or mail relay on your network, set:

```sh
ALLOW_PRIVATE_NETWORK_PROBES=true
```

See [Security](/self-hosting/security/#private-addresses-and-ssrf) for what that allows.
