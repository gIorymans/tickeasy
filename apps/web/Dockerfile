FROM node:22-alpine AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci

FROM node:22-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .
# NEXT_PUBLIC_* values are inlined at build time, so each environment builds its own image.
# Declared without defaults: an argument that is not passed stays unset, as in local builds.
ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_API_MOCK
ARG NEXT_PUBLIC_API_REAL_DOMAINS
ARG NEXT_PUBLIC_IDENTITY_MOCK
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_GOONG_API_KEY
ARG NEXT_PUBLIC_GOONG_MAPTILES_KEY
ARG NEXT_PUBLIC_SUPPORT_EMAIL
ARG NEXT_PUBLIC_SUPPORT_PHONE
ARG NEXT_PUBLIC_SUPPORT_ADDRESS
ARG NEXT_PUBLIC_BUGLOG_PROJECT_ID
ARG IMAGE_REMOTE_BASE_URLS
RUN --mount=type=cache,target=/root/.npm npm run build

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

COPY --from=builder /app/package.json /app/package-lock.json ./
# `next start` reads next.config.ts again. Without it the server runs on the default config:
# no `cacheComponents`, so the partially prerendered pages (home, search) fail with DYNAMIC_SERVER_USAGE.
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["npm", "run", "start"]
