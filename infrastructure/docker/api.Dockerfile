# Magical Mails API (local Docker dev). Runs TypeScript directly with tsx watch for live reload.
FROM node:24-bookworm-slim

RUN corepack enable && corepack prepare pnpm@12.10.1 --activate && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @magicalmails/api exec prisma generate

WORKDIR /repo/apps/api
ENV NODE_ENV=development PORT=4000
EXPOSE 4000

# Generate prisma client, apply migrations, seed sample catalogue and first admin, then watch with tsx.
CMD ["sh", "-c", "pnpm exec prisma generate && pnpm exec prisma migrate deploy && pnpm exec tsx src/seed.ts && pnpm exec tsx watch src/main.ts"]
