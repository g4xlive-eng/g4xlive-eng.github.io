# Stage 1: Build Next.js static frontend bundle
FROM node:22-bookworm-slim AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.21.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# Stage 2: Lightweight Node 22 runtime (built-in node:sqlite + API + static server)
FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8080
ENV ICMF_DB_PATH=/data/icmf-google.sqlite

RUN mkdir -p /data && chown -R node:node /data /app

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/out ./out
COPY --from=builder --chown=node:node /app/public/research ./public/research
COPY --from=builder --chown=node:node /app/drizzle ./drizzle
COPY --from=builder --chown=node:node /app/server ./server
COPY --from=builder --chown=node:node /app/scripts ./scripts
COPY --from=builder --chown=node:node /app/src/lib/storage.ts ./src/lib/storage.ts
COPY --from=builder --chown=node:node /app/serve.mjs ./serve.mjs

USER node
EXPOSE 8080
CMD ["node", "serve.mjs"]
