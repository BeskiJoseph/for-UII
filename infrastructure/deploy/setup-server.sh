#!/usr/bin/env bash
# =============================================================================
# Magical Mails - one-shot server setup (Ubuntu 22.04 / 24.04).
#
# Run this ONCE on a fresh server, as a normal sudo user (not root), from inside
# the cloned repo folder. It installs everything, builds the apps, sets up the
# database, and starts all three apps under pm2.
#
#   bash infrastructure/deploy/setup-server.sh
#
# It is safe to re-run: it skips installs that are already done.
# =============================================================================
set -euo pipefail

echo "==> Magical Mails server setup starting"

# --- 1. System packages ------------------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  echo "==> Installing Node.js 24"
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

sudo apt-get update -y
sudo apt-get install -y postgresql nginx git

command -v pnpm >/dev/null 2>&1 || sudo npm i -g pnpm@12.10.1
command -v pm2  >/dev/null 2>&1 || sudo npm i -g pm2

if ! command -v certbot >/dev/null 2>&1; then
  sudo snap install --classic certbot || sudo apt-get install -y certbot python3-certbot-nginx
fi

# --- 2. Local Postgres (skip if you use AWS RDS) -----------------------------
# Reads DB name/user/password from apps/api/.env (DATABASE_URL). If you use RDS,
# comment this whole block out and just set DATABASE_URL in apps/api/.env.
if [ "${SKIP_LOCAL_DB:-no}" != "yes" ]; then
  echo "==> Ensuring local Postgres role + database exist"
  DB_USER="$(grep -oP 'postgresql://\K[^:]+' apps/api/.env | head -1)"
  DB_PASS="$(grep -oP 'postgresql://[^:]+:\K[^@]+' apps/api/.env | head -1)"
  DB_NAME="$(grep -oP 'postgresql://[^/]+/\K[^?"'\''[:space:]]+' apps/api/.env | head -1)"
  sudo -u postgres psql -tc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1 \
    || sudo -u postgres psql -c "CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASS}';"
  sudo -u postgres psql -tc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1 \
    || sudo -u postgres psql -c "CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};"
fi

# --- 3. Install dependencies -------------------------------------------------
echo "==> Installing project dependencies"
pnpm install --frozen-lockfile

# --- 4. Database schema + seed ----------------------------------------------
echo "==> Pushing database schema and seeding"
# Versioned migrations only. NEVER run "prisma db push" against this database. If the database already exists from an
# earlier db push, first run the one-time baseline command from docs/payments-razorpay.md (section 'Existing databases').
pnpm --filter @magicalmails/api exec prisma migrate deploy
pnpm --filter @magicalmails/api exec prisma generate
pnpm --filter @magicalmails/api exec tsx src/seed.ts

# --- 5. Build all three apps -------------------------------------------------
echo "==> Building apps"
pnpm --filter @magicalmails/api build
pnpm --filter @magicalmails/storefront build
pnpm --filter @magicalmails/admin build

# --- 6. Start under pm2 ------------------------------------------------------
echo "==> Starting apps with pm2"
pm2 delete magicalmails-api magicalmails-store magicalmails-admin 2>/dev/null || true
pm2 start "pnpm --filter @magicalmails/api start"        --name magicalmails-api
PORT=3000 pm2 start "pnpm --filter @magicalmails/storefront start" --name magicalmails-store
PORT=3001 pm2 start "pnpm --filter @magicalmails/admin start"      --name magicalmails-admin
pm2 save

# --- 7. Automated Database Backups -------------------------------------------
echo "==> Configuring daily automated PostgreSQL backup cron job"
chmod +x infrastructure/deploy/backup-db.sh
CRON_JOB="0 2 * * * cd $(pwd) && bash infrastructure/deploy/backup-db.sh >> /var/log/magicalmails-backup.log 2>&1"
(crontab -l 2>/dev/null | grep -Fv "backup-db.sh" ; echo "${CRON_JOB}") | crontab -

echo ""
echo "==> Apps are running. Now set up Nginx + SSL (see infrastructure/deploy/README-DEPLOY.md step 7)."
echo "==> Run 'pm2 startup' and follow its printed command so apps restart after a reboot."
pm2 status
