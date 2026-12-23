#!/usr/bin/env bash
# The scan must stop an API key in a JSON file, and let a clean repository pass.
set -euo pipefail

SCAN="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/security-scan.sh"
REPO="$(mktemp -d)"
trap 'rm -rf "${REPO}"' EXIT
mkdir "${REPO}/scripts"
cp "${SCAN}" "${REPO}/scripts/"
git -C "${REPO}" init -q

git -C "${REPO}" add .
"${REPO}/scripts/security-scan.sh" >/dev/null || { echo "The scan refuses a clean repository." >&2; exit 1; }

HEX="$(printf 'a1%.0s' {1..16})"
for LINE in "{ \"SOME_API_KEY\": \"${HEX}\" }" "SOME_API_KEY=${HEX}" "the key is ${HEX:0:10}msh${HEX:0:15}"; do
  printf '%s\n' "${LINE}" > "${REPO}/config.json"
  git -C "${REPO}" add .
  if "${REPO}/scripts/security-scan.sh" >/dev/null 2>&1; then
    echo "The scan lets an API key pass." >&2
    exit 1
  fi
done
echo "Security scan test passed."
