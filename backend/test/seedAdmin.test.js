// The README sends the output straight into a file for `wrangler d1 execute --file`.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("seed-admin prints nothing but the SQL", () => {
  const script = fileURLToPath(new URL("../src/cli/seed-admin.js", import.meta.url));
  const env = { ...process.env, ADMIN_EMAIL: "Admin@Example.com", ADMIN_PASSWORD: "it's $ecret" };
  const { status, stdout } = spawnSync(process.execPath, [script], { env, encoding: "utf8" });
  assert.equal(status, 0);
  assert.match(stdout, /^INSERT INTO users .*'admin@example\.com'.*is_active = 1;\nUPDATE sessions .*'admin@example\.com'\);\nDELETE FROM rate_limits WHERE key = 'login\|admin@example\.com';\n$/s);
});
