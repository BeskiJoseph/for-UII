# Magical Mails Next.js frontend (local Docker dev). Runs in dev mode with live reload.
FROM node:24-bookworm-slim

ARG APP
ENV APP=${APP} NODE_ENV=development NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 WATCHPACK_POLLING=true

RUN corepack enable && corepack prepare pnpm@12.10.1 --activate
WORKDIR /repo

COPY . .
RUN pnpm install --frozen-lockfile

EXPOSE 3000 3001
CMD ["sh", "-c", "pnpm --filter @magicalmails/${APP} dev"]
