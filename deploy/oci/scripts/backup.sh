#!/usr/bin/env bash
set -euo pipefail

# Encrypted automated MySQL 8.0 + Uploads backup for Oracle Cloud Always Free VM.
# Uses OpenSSL AES-256-CBC with PBKDF2 (600,000 iterations) in streaming pipes so
# NO plaintext SQL dump or unencrypted media archive is ever written to disk.
#
# Usage:
#   ./backup.sh            # Full encrypted backup (MySQL + Uploads)
#   ./backup.sh --db-only  # Fast pre-deploy encrypted MySQL-only backup

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="${SCRIPT_DIR}/../docker-compose.yml"
ENV_FILE="${ENV_FILE:-/opt/theliems/.env.production}"
DATA_ROOT="${DATA_ROOT:-/opt/theliems/data}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/theliems/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DB_ONLY="false"

if [[ "${1:-}" == "--db-only" ]]; then
  DB_ONLY="true"
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "ERROR: Environment file not found: ${ENV_FILE}" >&2
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "ERROR: openssl is required for encrypted production backups." >&2
  exit 1
fi

# Safely load required variables without executing arbitrary shell code
read_env() {
  local key="$1"
  grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2- | tr -d '\r'
}

DB_NAME="$(read_env DB_NAME)"
DB_USER="$(read_env DB_USER)"
DB_PASSWORD="$(read_env DB_PASSWORD)"
BACKUP_ENCRYPTION_KEY="$(read_env BACKUP_ENCRYPTION_KEY)"
DB_NAME="${DB_NAME:-personal_site}"
DB_USER="${DB_USER:-theliems_app}"

if [[ -z "${DB_PASSWORD}" ]]; then
  echo "ERROR: DB_PASSWORD is empty in ${ENV_FILE}" >&2
  exit 1
fi

if [[ ${#BACKUP_ENCRYPTION_KEY} -lt 32 ]] || [[ "${BACKUP_ENCRYPTION_KEY}" == replace-with-* ]]; then
  echo "ERROR: BACKUP_ENCRYPTION_KEY must be a strong secret (>= 32 chars) in ${ENV_FILE}. Refusing unencrypted backup." >&2
  exit 1
fi

umask 077
STAMP="$(date -u +%Y%m%d-%H%M%S)"
TARGET_DIR="${BACKUP_ROOT}/backup-${STAMP}"
mkdir -p "${TARGET_DIR}"
chmod 700 "${TARGET_DIR}"

export BACKUP_ENCRYPTION_KEY
trap 'unset BACKUP_ENCRYPTION_KEY' EXIT

echo "[backup] Starting encrypted backup at ${TARGET_DIR} (db_only=${DB_ONLY})"

# 1. Consistent InnoDB dump -> gzip -> AES-256-CBC (PBKDF2 600k) directly to .enc
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T \
  -e MYSQL_PWD="${DB_PASSWORD}" mysql \
  mysqldump \
    --single-transaction \
    --quick \
    --routines \
    --triggers \
    --events \
    --default-character-set=utf8mb4 \
    --set-gtid-purged=OFF \
    --no-tablespaces \
    -u "${DB_USER}" "${DB_NAME}" \
  | gzip -6 \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_ENCRYPTION_KEY \
    -out "${TARGET_DIR}/database.sql.gz.enc"

if [[ ! -s "${TARGET_DIR}/database.sql.gz.enc" ]]; then
  echo "ERROR: database.sql.gz.enc is empty" >&2
  exit 1
fi

# 2. Uploads archive -> AES-256-CBC (PBKDF2 600k) directly to .enc (unless --db-only)
if [[ "${DB_ONLY}" != "true" ]]; then
  if [[ -d "${DATA_ROOT}/uploads" ]]; then
    tar -C "${DATA_ROOT}" -czf - uploads \
      | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_ENCRYPTION_KEY \
        -out "${TARGET_DIR}/uploads.tar.gz.enc"
    if [[ ! -s "${TARGET_DIR}/uploads.tar.gz.enc" ]]; then
      echo "ERROR: uploads.tar.gz.enc is empty" >&2
      exit 1
    fi
  else
    echo "WARN: Uploads directory not found at ${DATA_ROOT}/uploads" >&2
  fi
fi

# 3. Manifest & SHA-256 checksums (never includes keys or credentials)
{
  echo "created_at_utc=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "database=${DB_NAME}"
  echo "db_only=${DB_ONLY}"
  echo "encryption=openssl-aes-256-cbc-pbkdf2-600000"
  echo "arch=$(uname -m)"
} > "${TARGET_DIR}/MANIFEST.txt"

(
  cd "${TARGET_DIR}"
  sha256sum ./* | grep -v 'CHECKSUMS.sha256' > CHECKSUMS.sha256
)
chmod 600 "${TARGET_DIR}"/*

# 4. Prune backups older than RETENTION_DAYS
find "${BACKUP_ROOT}" -maxdepth 1 -type d -name 'backup-*' -mtime "+${RETENTION_DAYS}" -exec rm -rf {} +

echo "[backup] Encrypted backup completed and checksummed: ${TARGET_DIR}"
ls -lh "${TARGET_DIR}"
