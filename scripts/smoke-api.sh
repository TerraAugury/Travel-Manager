#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT_DIR}/.env"

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing ${ENV_FILE}. Create it from .env.example first." >&2
  exit 1
fi

set -a
source "${ENV_FILE}"
set +a

API_BASE_URL="${API_BASE_URL:-http://localhost/api}"

echo "1) Health checks"
curl -fsS "${API_BASE_URL}/health" >/dev/null
curl -fsS "${API_BASE_URL}/health/db" >/dev/null
echo "   OK"

if [[ -z "${ADMIN_EMAIL:-}" || -z "${ADMIN_PASSWORD:-}" ]]; then
  echo "2) Auth check skipped (set ADMIN_EMAIL and ADMIN_PASSWORD to enable)."
  exit 0
fi

echo "2) Auth and data checks"
source "${ROOT_DIR}/scripts/api-login.sh"

curl -fsS "${API_BASE_URL}/auth/me" -H "Authorization: Bearer ${TOKEN}" >/dev/null
curl -fsS "${API_BASE_URL}/trips" -H "Authorization: Bearer ${TOKEN}" >/dev/null
echo "   OK"

