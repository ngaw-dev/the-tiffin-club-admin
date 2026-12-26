# syntax=docker/dockerfile:1

# ---------- deps ----------
# Shared dependency layer, cached until package.json/lock/workspace change
FROM node:24-alpine AS deps
WORKDIR /app
# pnpm-workspace.yaml must be present: it carries the allowBuilds policy
# that pnpm 12 enforces even with --frozen-lockfile.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack enable && pnpm install --frozen-lockfile

# ---------- dev ----------
# `docker compose --profile dev up dev` — bind-mount friendly, hot reload
FROM node:24-alpine AS dev
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# File watching inside containers requires polling.
# The `dev` script is bare `next dev` (host orchestrator runs outside).
ENV WATCHPACK_POLLING=true
RUN corepack enable
CMD ["pnpm", "run", "dev:server"]

# ---------- builder ----------
FROM node:24-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Emits .next/standalone (output: "standalone" in next.config.ts).
RUN corepack enable && pnpm run build:server

# ---------- runner ----------
FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs
# standalone output excludes these two; they must be copied in manually
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
CMD ["node", "server.js"]
