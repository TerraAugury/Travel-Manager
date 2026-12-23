# Sourced by the scripts that call the API as admin. Needs API_BASE_URL, ADMIN_EMAIL and
# ADMIN_PASSWORD; sets TOKEN, or stops the script when the login fails.
LOGIN_PAYLOAD="$(printf '{"email":"%s","password":"%s"}' "$ADMIN_EMAIL" "$ADMIN_PASSWORD")"
LOGIN_RESPONSE="$(curl -sS -X POST "${API_BASE_URL}/auth/login" \
  -H "Content-Type: application/json" \
  -d "${LOGIN_PAYLOAD}")"

TOKEN="$(printf '%s' "${LOGIN_RESPONSE}" | node -e '
let data = "";
process.stdin.on("data", (c) => data += c);
process.stdin.on("end", () => {
  try {
    const json = JSON.parse(data || "{}");
    process.stdout.write(json.token || "");
  } catch {
    process.stdout.write("");
  }
});
')"

if [[ -z "${TOKEN}" ]]; then
  echo "Login failed. Response:" >&2
  echo "${LOGIN_RESPONSE}" >&2
  exit 1
fi
