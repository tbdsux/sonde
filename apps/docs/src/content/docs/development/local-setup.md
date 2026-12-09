---
title: Local setup
description: Run Sonde from source, the repository layout, and the checks to run before committing.
sidebar:
  order: 1
---

## Repository layout

| Path | What |
| :-- | :-- |
| `apps/web` | Dashboard: TanStack Start, oRPC. |
| `apps/worker` | pg-boss worker: dispatcher, probers, incident engine, alerts. |
| `apps/docs` | This documentation site (Astro Starlight). |
| `packages/db` | Drizzle schema and migrations for `sonde_app`. |
| `packages/clickhouse` | ClickHouse client, migrations and analytics queries. |
| `packages/queue` | pg-boss setup and job types on `sonde_queue`. |
| `packages/shared` | Zod schemas shared by forms and API, crypto, logger. |

It's a pnpm workspace driven by Turborepo. Code rules are in `CODING_GUIDELINES.md`.

## Run everything in Docker

Needs only Docker.

```sh
cp .env.example .env    # then set APP_ENCRYPTION_KEY
docker compose -f docker-compose.dev.yml up
```

`postgres` and `clickhouse` start, `migrate` installs dependencies into container volumes and runs the migrations,
then `web` (Vite with hot reload), `worker` (restarts on source changes) and `docs` (this site, with hot reload)
start, plus Mailpit.

| URL | What |
| :-- | :-- |
| `http://localhost:3000` | Dashboard. On first run, create the admin on `/setup`. |
| `http://localhost:4321` | These docs. Dev only: the production stack doesn't include them. |
| `http://localhost:8025` | Mailpit, catches email from SMTP channels. |
| `localhost:5432`, `localhost:8123` | Postgres, ClickHouse HTTP. |

To test email alerts, create an SMTP channel with host `mailpit`, port `1025`, implicit TLS off, and set
`ALLOW_PRIVATE_NETWORK_PROBES=true` in `.env`.

- The repo is bind-mounted, and every `node_modules` is a named volume, so the host's builds never reach the
  containers. After a dependency change, run `docker compose -f docker-compose.dev.yml up -d` (reinstalls), then
  `docker compose -f docker-compose.dev.yml restart web worker`.
- A new workspace package needs its own `node_modules` volume in `docker-compose.dev.yml`.
- Reset all data with `docker compose -f docker-compose.dev.yml down -v`.

## Run the apps on the host

Needs Node 22+ and pnpm 12, with the databases still in Docker:

```sh
pnpm install
docker compose -f docker-compose.dev.yml up -d --wait postgres clickhouse mailpit
pnpm db:migrate:all
pnpm dev
```

`pnpm dev` starts the dashboard on port 3000 (match `APP_URL`), the worker with hot reload, and this docs
site on port 4321. SMTP channels use `localhost:1025` from the host.

## Checks

```sh
pnpm turbo run lint typecheck build test
```

`pnpm install` points git at `.githooks`, whose pre-commit hook runs lint and typecheck.

## This documentation

The docs live in `apps/docs/src/content/docs/` as Markdown. Each folder is a sidebar section; `sidebar.order` in a
page's front matter sets its position.

```sh
pnpm --filter @sonde/docs dev      # http://localhost:4321
pnpm --filter @sonde/docs build    # static site in apps/docs/dist
```
