# syntax=docker/dockerfile:1
# Dashboard image. Build from the repo root: docker build -f apps/web/Dockerfile .

FROM node:24-trixie-slim AS builder
RUN npm install --global pnpm@12.16.1
WORKDIR /repo

# The store download is cached until the lockfile changes; source edits only rerun the steps below it.
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter @sonde/web... && pnpm --filter @sonde/web build

FROM node:24-trixie-slim AS runner
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app
# Nitro's .output is self-contained: bundled server, traced node_modules and static assets. Root-owned, read-only.
COPY --from=builder /repo/apps/web/.output ./.output
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", ".output/server/index.mjs"]
