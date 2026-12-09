# syntax=docker/dockerfile:1
# Worker image, also the one-shot migrator. Build from the repo root: docker build -f apps/worker/Dockerfile .

FROM node:24-trixie-slim AS builder
RUN npm install --global pnpm@12.16.1
WORKDIR /repo

# The store download is cached until the lockfile changes; source edits only rerun the steps below it.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
# A standalone copy of the worker with production deps only; the workspace packages come along as TS source.
RUN pnpm --filter @sonde/worker deploy --prod /prod/worker

FROM node:24-trixie-slim AS runner
ENV NODE_ENV=production \
    HEALTHZ_PORT=3001
WORKDIR /app
COPY --from=builder /prod/worker ./
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.HEALTHZ_PORT + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# tsx runs the TypeScript in-process (no build step: the workspace packages export .ts). Migrator: src/migrate.ts.
CMD ["node", "--import", "tsx", "src/index.ts"]
