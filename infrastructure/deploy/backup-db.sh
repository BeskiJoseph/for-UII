#!/usr/bin/env bash
# =============================================================================
# Magical Mails - Automated PostgreSQL Backup & Disaster Recovery Script
#
# Dumps the local PostgreSQL database, compresses it, verifies dump integrity,
# rotates local copies older than 14 days, and optionally syncs to an S3 bucket.
#
# Usage:
#   bash infrastructure/deploy/backup-db.sh
# Scheduled via crontab:
#   0 2 * * * /bin/bash /opt/magicalmails/infrastructure/deploy/backup-db.sh >> /var/log/magicalmails-backup.log 2>&1
# =============================================================================
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/magicalmails}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
ENV_FILE="${ENV_FILE:-apps/api/.env}"

# Read database connection parameters from env file if available
if [ -f "${ENV_FILE}" ]; then
  DATABASE_URL="$(grep -oP '^DATABASE_URL=\K.*' "${ENV_FILE}" | tr -d '\"'\''')"
else
  DATABASE_URL="${DATABASE_URL:-}"
fi

if [ -z "${DATABASE_URL}" ]; then
  echo "[ERROR] DATABASE_URL is not set and could not be read from ${ENV_FILE}" >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

DUMP_FILE="${BACKUP_DIR}/db_${TIMESTAMP}.dump"
GZ_FILE="${DUMP_FILE}.gz"

echo "==> [${TIMESTAMP}] Starting PostgreSQL backup..."

# Extract dump using custom format (-Fc is compressed and supports pg_restore selective restore)
pg_dump -Fc "${DATABASE_URL}" > "${DUMP_FILE}"

# Verify dump file integrity before compressing
if ! pg_restore --list "${DUMP_FILE}" >/dev/null 2>&1; then
  echo "[ERROR] Backup verification failed for ${DUMP_FILE}. Corrupted dump!" >&2
  rm -f "${DUMP_FILE}"
  exit 1
fi

# Gzip compress and secure permissions
gzip -f "${DUMP_FILE}"
chmod 600 "${GZ_FILE}"

FILE_SIZE="$(du -h "${GZ_FILE}" | cut -f1)"
echo "==> [SUCCESS] Verified backup created at ${GZ_FILE} (${FILE_SIZE})"

# Optional S3 off-site sync
if [ -n "${S3_BACKUP_BUCKET:-}" ] && command -v aws >/dev/null 2>&1; then
  echo "==> Syncing to off-site S3 bucket: s3://${S3_BACKUP_BUCKET}/backups/db/"
  aws s3 cp "${GZ_FILE}" "s3://${S3_BACKUP_BUCKET}/backups/db/$(basename "${GZ_FILE}")"
  echo "==> [SUCCESS] Uploaded to S3"
fi

# Rotate backups older than 14 days
echo "==> Rotating local backups older than 14 days..."
find "${BACKUP_DIR}" -type f -name "db_*.dump.gz" -mtime +14 -delete
echo "==> [DONE] Backup workflow completed successfully."
