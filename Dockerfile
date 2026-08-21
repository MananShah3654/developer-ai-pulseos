# syntax=docker/dockerfile:1

# PulseOS web — Cloud Run image (§61).
#
# Requirements this image satisfies:
#   - listens on $PORT                 (Cloud Run injects it; default 8080)
#   - stateless, no local disk writes  (durable state -> Firestore / Cloud Storage)
#   - handles SIGTERM cleanly          (Next's standalone server traps it)
#   - exposes a health endpoint        (/api/health)

# ---------------------------------------------------------------------------
# deps — install with the lockfile only, so this layer caches across code edits
# ---------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /app

# Workspace manifests must be present before `npm ci` can resolve the tree.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY packages/ai/package.json packages/ai/
COPY packages/application/package.json packages/application/
COPY packages/auth/package.json packages/auth/
COPY packages/database/package.json packages/database/
COPY packages/domain/package.json packages/domain/
COPY packages/events/package.json packages/events/
COPY packages/observability/package.json packages/observability/
COPY packages/shared/package.json packages/shared/
COPY packages/storage/package.json packages/storage/
COPY packages/ui/package.json packages/ui/
COPY packages/validation/package.json packages/validation/
COPY packages/integrations/github/package.json packages/integrations/github/
COPY packages/integrations/jira/package.json packages/integrations/jira/
COPY workers/document-processing/package.json workers/document-processing/
COPY workers/event-processing/package.json workers/event-processing/
COPY workers/meeting-processing/package.json workers/meeting-processing/

RUN npm ci

# ---------------------------------------------------------------------------
# builder — compile the Next.js app into a standalone server bundle
# ---------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npm run build --workspace @pulseos/web

# ---------------------------------------------------------------------------
# runner — minimal runtime image, no node_modules, non-root
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0

# `node` (uid 1000) ships with the base image — no root at runtime.
USER node

# `output: 'standalone'` emits the server plus only the traced dependencies,
# rooted at the workspace so /packages imports resolve.
COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=node:node /app/apps/web/public ./apps/web/public

EXPOSE 8080

# Cloud Run uses its own probes; this helps local runs and `docker compose`.
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/web/server.js"]
