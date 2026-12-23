import crypto from "node:crypto";
import { loginLimitKey } from "../security/rateLimiter.js";
import { hashPassword } from "../security/passwords.js";

function getSeedInput() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "").trim(); // as the login does
  const displayName = String(process.env.ADMIN_DISPLAY_NAME || "Admin").trim();

  if (!email || !email.includes("@")) {
    throw new Error("ADMIN_EMAIL is required and must look like an email.");
  }
  if (!password) {
    throw new Error("ADMIN_PASSWORD is required.");
  }
  if (!displayName) {
    throw new Error("ADMIN_DISPLAY_NAME cannot be empty.");
  }

  return { email, password, displayName };
}

function sqlStr(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function main() {
  const { email, password, displayName } = getSeedInput();
  const passwordHash = await hashPassword(password);
  const id = crypto.randomUUID();

  const sql = [
    `INSERT INTO users (id, email, display_name, password_hash, role, is_active)`,
    `VALUES (${sqlStr(id)}, ${sqlStr(email)}, ${sqlStr(displayName)}, ${sqlStr(passwordHash)}, 'admin', 1)`,
    `ON CONFLICT (email) DO UPDATE SET`,
    `  display_name = excluded.display_name,`,
    `  password_hash = excluded.password_hash,`,
    `  role = 'admin',`,
    `  is_active = 1;`,
    // Also the way back in after a lost phone: nobody stays signed in.
    `UPDATE sessions SET revoked_at = datetime('now') WHERE revoked_at IS NULL`,
    `  AND user_id = (SELECT id FROM users WHERE email = ${sqlStr(email)});`,
    `DELETE FROM rate_limits WHERE key = ${sqlStr(loginLimitKey(email))};`
  ].join("\n");

  console.log(sql);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
