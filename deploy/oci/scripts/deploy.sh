#!/usr/bin/env bash
set -euo pipefail

# Safe production deployment script triggered on Oracle Cloud ARM64 VM
# (by GitHub Actions on push to `main`, or manually via SSH).

APP_DIR="${APP_DIR:-/opt/theliems/app}"
ENV_FILE="${ENV_FILE:-/opt/theliems/.env.production}"
COMPOSE_FILE="${APP_DIR}/deploy/oci/docker-compose.yml"
LOCK_FILE="/tmp/theliems-deploy.lock"

exec 9>"${LOCK_FILE}"
if ! flock -n 9; then
  echo "ERROR: Another deployment is already in progress." >&2
  exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "ERROR: Missing ${ENV_FILE}" >&2
  exit 1
fi

cd "${APP_DIR}"
echo "[deploy] Starting deploy on $(uname -m) at $(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 1. Pre-deploy safety DB backup (fast)
if docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" ps --status running --services | grep -qx "mysql"; then
  "${APP_DIR}/deploy/oci/scripts/backup.sh" --db-only
else
  echo "[deploy] MySQL not yet running; skipping pre-deploy DB backup."
fi

# 2. Sync strictly to GitHub `main`
git fetch origin main
git checkout main
git reset --hard origin/main
COMMIT_SHA="$(git rev-parse --short HEAD)"
echo "[deploy] Building commit ${COMMIT_SHA} from origin/main..."

# 3. Ensure persistent host directories exist with correct permissions
DATA_ROOT="$(grep -E '^DATA_ROOT=' "${ENV_FILE}" | tail -n 1 | cut -d'=' -f2- | tr -d '\r')"
DATA_ROOT="${DATA_ROOT:-/opt/theliems/data}"
mkdir -p "${DATA_ROOT}/mysql" "${DATA_ROOT}/uploads" "${DATA_ROOT}/caddy/data" "${DATA_ROOT}/caddy/config"

# 4. Build ARM64 web image and restart services
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d mysql
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" build web
docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d --remove-orphans web caddy

# 5. Wait for internal /api/health check
echo "[deploy] Waiting for web container healthcheck..."
HEALTHY="false"
for i in $(seq 1 24); do
  if docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" exec -T web \
    node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    HEALTHY="true"
    break
  fi
  sleep 3
done

if [[ "${HEALTHY}" != "true" ]]; then
  echo "ERROR: Healthcheck failed after deploy!" >&2
  docker compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" logs --tail=60 web
  exit 1
fi

# 6. Clean dangling images to preserve Always Free boot volume space
docker image prune -f >/dev/null 2>&1 || true

echo "[deploy] SUCCESS: Commit ${COMMIT_SHA} is live and healthy."
