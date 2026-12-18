<p align="center">
  <img src=".github/banner.svg" alt="Sonde: self-hosted uptime monitoring" width="100%">
</p>

# Sonde

Self-hosted uptime monitoring: monitors that check HTTP/TCP/heartbeat resources, public status pages and
embeddable badges built from those, SSL expiry warnings, incidents, and alerts (Webhook, Discord, Telegram, SMTP), with analytics in ClickHouse. Code rules are in
[CODING_GUIDELINES.md](CODING_GUIDELINES.md).

| Path | What |
| :-- | :-- |
| `apps/web` | Dashboard: TanStack Start, oRPC |
| `apps/worker` | pg-boss worker: dispatcher, probers, incident engine, alerts |
| `apps/docs` | User and self-hosting docs: Astro Starlight. `pnpm --filter @sonde/docs dev` → <http://localhost:4321> |
| `packages/*` | `db` (Drizzle, `sonde_app`), `clickhouse`, `queue` (pg-boss, `sonde_queue`), `shared` |

## Development

Needs Docker. Host-based dev also needs Node 22+ and pnpm 12.

```bash
cp .env.example .env    # then set APP_ENCRYPTION_KEY
docker compose -f docker-compose.dev.yml up
```

Everything runs in containers with hot reload: `postgres` + `clickhouse` → `migrate` (one-shot: `pnpm install` into
the container volumes, then Postgres and ClickHouse migrations) → `web` (Vite with HMR) + `worker` (restarts when
`apps/worker` or `packages/*` source changes) + `docs` (Astro with hot reload), plus Mailpit.

| Where | What |
| :-- | :-- |
| <http://localhost:3000> | Dashboard (`WEB_PORT`). First run: create the superadmin on `/setup` |
| <http://localhost:4321> | Docs (`DOCS_PORT`). Dev only: the production stack has no docs service |
| <http://localhost:8025> | Mailpit (`MAILPIT_UI_PORT`). SMTP channels: host `mailpit`, port `1025`, TLS off (needs `ALLOW_PRIVATE_NETWORK_PROBES=true`) |
| `localhost:5432` / `localhost:8123` | Postgres / ClickHouse HTTP (`POSTGRES_PORT` / `CLICKHOUSE_HTTP_PORT`) |

- The repo is bind-mounted. Every `node_modules` and the pnpm store are named volumes, so the host's macOS builds
  never reach the containers. After a dependency change: `docker compose -f docker-compose.dev.yml up -d` (reruns
  `migrate`, which reinstalls), then `docker compose -f docker-compose.dev.yml restart web worker`.
- A new workspace package needs its own `node_modules` volume in `docker-compose.dev.yml`.
- Logs: `docker compose -f docker-compose.dev.yml logs -f web worker`. Reset all data: `down -v`.

Host-based instead (apps on the host, databases in Docker):

```bash
pnpm install            # also points git at .githooks (pre-commit: lint + typecheck)
docker compose -f docker-compose.dev.yml up -d --wait postgres clickhouse mailpit
pnpm db:migrate:all
pnpm dev                # web on :3000 (match APP_URL), worker with hot reload
```

Every published port is set in `.env` (see `.env.example`). Host-based SMTP channels use `localhost:1025`
(`MAILPIT_SMTP_PORT`). Mailpit is a private address, so set `ALLOW_PRIVATE_NETWORK_PROBES=true` in `.env` to send to it.
Checks: `pnpm turbo run lint typecheck build test`.

## Production (Docker Compose)

```bash
cp .env.example .env
```

Set at least these in `.env`:

- `POSTGRES_PASSWORD`, `CLICKHOUSE_PASSWORD`: URL-safe, e.g. `openssl rand -hex 24`
- `APP_ENCRYPTION_KEY`: `openssl rand -hex 32`. Keep it: changing it makes stored secrets unreadable
- `APP_URL`: the public URL, e.g. `https://sonde.example.com`
- `SONDE_HTTP_PORT` / `SONDE_HTTPS_PORT` if 80 / 443 are taken

```bash
docker compose up -d --build
```

Open `APP_URL` and create the superadmin on `/setup`.

Startup order: `postgres` + `clickhouse` healthy → `migrate` (one-shot: Postgres and ClickHouse migrations) →
`dashboard` + `worker` → `nginx`. Only nginx is published. Healthchecks: dashboard `GET /api/health`, worker
`GET :3001/healthz`, nginx `GET /nginx-health`.

- **Upgrade:** `git pull && docker compose up -d --build`. `migrate` reruns and applies only new migrations.
- **TLS:** let nginx do it with [docker/nginx/tls.conf.example](docker/nginx/tls.conf.example) (certbot renewal,
  HTTP→HTTPS redirect), or terminate it in front (host nginx, Cloudflare Tunnel) and point that at `SONDE_HTTP_PORT`.
  Behind a proxy, uncomment the trusted-proxy block in [docker/nginx/nginx.conf](docker/nginx/nginx.conf) so rate
  limits see real visitor IPs. Steps: docs, Self-hosting → Operations → HTTPS.
- **Homelab targets:** set `ALLOW_PRIVATE_NETWORK_PROBES=true` to probe private/LAN addresses, or to send alerts to a
  webhook or mail relay on your LAN.
- **Logs:** `docker compose logs -f worker dashboard`. Set `LOG_LEVEL=debug` for per-check lines.
- **Backups:** the `postgres-data` volume holds users, monitors and incidents; `clickhouse-data` holds check history.

Docker restarts crashed containers (`restart: unless-stopped`), but plain Compose does not restart a container
only because its healthcheck fails.

## License

[MIT](LICENSE)
