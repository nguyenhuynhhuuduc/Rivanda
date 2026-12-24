#!/usr/bin/env bash
set -euo pipefail

# Guarded encrypted restore script for MySQL 8.0 + Uploads on Oracle Cloud Always Free VM.
# Decrypts AES-256-CBC (PBKDF2 600k) archives in streaming pipes without writing plaintext SQL to disk.
#
# Usage:
#   ./restore.sh /opt/theliems/backups/backup-YYYYMMDD-HHMMSS --confirm-restore [--db-only]

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <backup-dir> --confirm-restore [--db-only]" >&2
  exit 1
fi

BACKUP_DIR="$1"
CONFIRM_FLAG="${2:-}"
MODE_FLAG="${3:-}"

if [[ "${CONFIRM_FLAG}" != "--confirm-restore" ]]; then
  echo "ERROR: Explicit --confirm-restore flag is required." >&2
  exit 1
fi

DB_FILE_ENC="${BACKUP_DIR}/database.sql.gz.enc"
DB_FILE_RAW="${BACKUP_DIR}/database.sql.gz"
UPLOADS_FILE_ENC="${BACKUP_DIR}/uploads.tar.gz.enc"
UPLOADS_FILE_RAW="${BACKUP_DIR}/uploads.tar.gz"

if [[ ! -d "${BACKUP_DIR}" || ( ! -f "${DB_FILE_ENC}" && ! -f "${DB_FILE_RAW}" ) ]]; then
  echo "ERROR: Backup directory or database archive (.sql.gz.enc or .sql.gz) not found in ${BACKUP_DIR}" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="${SCRIPT_DIR}/../docker-compose.yml"
ENV_FILE="${ENV_FILE:-/opt/theliems/.env.production}"
DATA_ROOT="${DATA_ROOT:-/opt/theliems/data}"

read_env() {
  local key="$1"
  grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2- | tr -d '\r'
}

DB_NAME="$(read_env DB_NAME)"
DB_USER="$(read_env DB_USER)"
DB_PASSWORD="$(read_env DB_PASSWORD)"
MYSQL_ROOT_PASSWORD="$(read_env MYSQL_ROOT_PASSWORD)"
BACKUP_ENCRYPTION_KEY="$(read_env BACKUP_ENCRYPTION_KEY)"
DB_NAME="${DB_NAME:-personal_site}"
DB_USER="${DB_USER:-theliems_app}"

if [[ -f "${DB_FILE_ENC}" || -f "${UPLOADS_FILE_ENC}" ]]; then
  if [[ ${#BACKUP_ENCRYPTION_KEY} -lt 32 ]]; then
    echo "ERROR: BACKUP_ENCRYPTION_KEY is missing or too short in ${ENV_FILE}." >&2
    exit 1
  fi
  export BACKUP_ENCRYPTION_KEY
  trap 'unset BACKUP_ENCRYPTION_KEY' EXIT
fi

# 1. Verify SHA-256 checksums if present
if [[ -f "${BACKUP_DIR}/CHECKSUMS.sha256" ]]; then
  echo "[restore] Verifying SHA-256 checksums..."
  (cd "${BACKUP_DIR}" && sha256sum -c CHECKSUMS.sha256)
fi

# 2. Take automatic pre-restore encrypted safety backup if MySQL is running
echo "[restore] Taking encrypted safety snapshot before restore..."
"${SCRIPT_DIR}/backup.sh" --db-only || echo "WARN: Pre-restore snapshot skipped (empty/new DB)"

# 3. Stop web container during restore to prevent concurrent writes
echo "[restore] Stopping web container..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" stop web || true

# 4. Recreate database cleanly and stream-restore SQL dump
echo "[restore] Restoring MySQL database ${DB_NAME}..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
  -e MYSQL_PWD="${MYSQL_ROOT_PASSWORD}" mysql \
  mysql -u root -e "DROP DATABASE IF EXISTS \`${DB_NAME}\`; CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%'; FLUSH PRIVILEGES;"

if [[ -f "${DB_FILE_ENC}" ]]; then
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_ENCRYPTION_KEY -in "${DB_FILE_ENC}" \
    | gunzip -c \
    | sed -E '/^[[:space:]]*(CREATE DATABASE|USE[[:space:]]+`?[^`;[:space:]]+`?;)/Id' \
    | docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
        -e MYSQL_PWD="${DB_PASSWORD}" mysql \
        mysql --default-character-set=utf8mb4 -u "${DB_USER}" "${DB_NAME}"
else
  gunzip -c "${DB_FILE_RAW}" \
    | sed -E '/^[[:space:]]*(CREATE DATABASE|USE[[:space:]]+`?[^`;[:space:]]+`?;)/Id' \
    | docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
        -e MYSQL_PWD="${DB_PASSWORD}" mysql \
        mysql --default-character-set=utf8mb4 -u "${DB_USER}" "${DB_NAME}"
fi

# 5. Restore uploads if present and not --db-only
if [[ "${MODE_FLAG}" != "--db-only" && ( -f "${UPLOADS_FILE_ENC}" || -f "${UPLOADS_FILE_RAW}" ) ]]; then
  echo "[restore] Restoring uploads to ${DATA_ROOT}/uploads..."
  STAGE_DIR="${DATA_ROOT}/uploads-restore-tmp"
  rm -rf "${STAGE_DIR}"
  mkdir -p "${STAGE_DIR}"
  if [[ -f "${UPLOADS_FILE_ENC}" ]]; then
    openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_ENCRYPTION_KEY -in "${UPLOADS_FILE_ENC}" \
      | tar -C "${STAGE_DIR}" -xzf -
  else
    tar -C "${STAGE_DIR}" -xzf "${UPLOADS_FILE_RAW}"
  fi
  if [[ ! -d "${STAGE_DIR}/uploads" ]]; then
    echo "ERROR: uploads archive does not contain an uploads/ directory." >&2
    rm -rf "${STAGE_DIR}"
    exit 1
  fi
  if [[ -d "${DATA_ROOT}/uploads" ]]; then
    mv "${DATA_ROOT}/uploads" "${DATA_ROOT}/uploads-prev-$(date -u +%Y%m%d-%H%M%S)"
  fi
  mv "${STAGE_DIR}/uploads" "${DATA_ROOT}/uploads"
  rm -rf "${STAGE_DIR}"
  # Container drops privileges to UID 1000 (node:node)
  chown -R 1000:1000 "${DATA_ROOT}/uploads"
fi

# 6. Verify table count and restart web + caddy
TABLE_COUNT="$(docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
  -e MYSQL_PWD="${DB_PASSWORD}" mysql \
  mysql -N -B -u "${DB_USER}" "${DB_NAME}" -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';" | tr -d '\r')"

echo "[restore] Restored ${TABLE_COUNT} tables into ${DB_NAME}. Starting web + caddy..."
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d web caddy

echo "[restore] Done! Verify https://theliems.blog/api/health once healthy."
