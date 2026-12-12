# Multi‑stage Dockerfile for the Magical Mails Gift‑Card monorepo
# ---------------------------------------------------------------
# 1️⃣ Build stage – install dependencies and compile all packages
# ---------------------------------------------------------------
FROM node:24-alpine AS builder
WORKDIR /app

# Install pnpm (fast, deterministic) and copy lockfile
RUN npm install -g pnpm@12.10.1
COPY pnpm-lock.yaml .
COPY . .

# Install all workspace deps (frozen lockfile) and build each package
RUN pnpm install --frozen-lockfile && \
    pnpm --filter @magicalmails/api run build && \
    pnpm --filter @magicalmails/storefront run build && \
    pnpm --filter @magicalmails/admin run build

# ---------------------------------------------------------------
# 2️⃣ Runtime stage – minimal image with only production files
# ---------------------------------------------------------------
FROM node:24-alpine AS runtime
WORKDIR /app

# Copy production node_modules and built outputs from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/storefront/.next ./apps/storefront/.next
COPY --from=builder /app/apps/admin/.next ./apps/admin/.next
COPY --from=builder /app/apps/storefront/next.config.ts ./apps/storefront/next.config.ts
COPY --from=builder /app/apps/admin/next.config.ts ./apps/admin/next.config.ts
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=builder /app/tsconfig.base.json ./tsconfig.base.json

# Install only production deps (skip devDeps & scripts)
RUN npm install -g pnpm@12.10.1 && \
    pnpm install --prod --frozen-lockfile

# Expose ports used by services (API: 4000, Storefront: 3000, Admin: 3001)
EXPOSE 4000 3000 3001

# The container will be started with entrypoint.sh that decides
# which service to run based on the environment variable SERVICE_NAME.
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

ENTRYPOINT ["/app/entrypoint.sh"]
