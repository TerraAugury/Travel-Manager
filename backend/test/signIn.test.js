// What someone who reads this code could try: many addresses, guessing who has an account, an old phone.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../src/security/passwords.js";
import { sqliteTest, openApp, CO_EDITOR, OWNER } from "./sqliteD1.js";

async function open() {
  const app = await openApp({ env: { DEV_AUTH_X_USER_ID_FALLBACK: "true" } });
  app.db.prepare("UPDATE users SET email = 'ben@example.com', password_hash = ? WHERE id = ?").run(await hashPassword("right-password"), CO_EDITOR);
  app.db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(OWNER);
  const login = (password, ip, email = "ben@example.com") => app.call("POST", "/auth/login", { email, password }, "", { "cf-connecting-ip": ip });
  const me = async (token) => (await app.call("GET", "/auth/me", undefined, "", { authorization: `Bearer ${token}` })).status;
  return { ...app, login, me };
}

sqliteTest("after five wrong passwords an account waits, from whatever address, and others do not", async () => {
  const { login } = await open();
  for (let i = 1; i <= 5; i += 1) assert.equal((await login("wrong", `203.0.113.${i}`)).status, 401);
  assert.equal((await login("right-password", "2001:db8::1")).status, 429);
  assert.equal((await login("wrong", "203.0.113.1", "anna@example.com")).status, 401);
});

sqliteTest("a new password from the Admin, or the setup command, ends the wait", async () => {
  const { call, db, login } = await open();
  const lock = async () => { for (let i = 1; i <= 6; i += 1) await login("wrong", "203.0.113.1"); };
  await lock();
  await call("PATCH", `/admin/users/${CO_EDITOR}`, { password: "another-password" });
  assert.equal((await login("another-password", "203.0.113.1")).status, 200);
  await lock();
  const script = fileURLToPath(new URL("../src/cli/seed-admin.js", import.meta.url));
  db.exec(spawnSync(process.execPath, [script], { env: { ...process.env, ADMIN_EMAIL: "ben@example.com", ADMIN_PASSWORD: "a third password" }, encoding: "utf8" }).stdout);
  assert.equal((await login("a third password", "203.0.113.1")).status, 200);
});

sqliteTest("signing in starts the count again, so many devices are no problem", async () => {
  const { login } = await open();
  for (let i = 1; i <= 4; i += 1) await login("wrong", "203.0.113.1");
  for (let i = 1; i <= 7; i += 1) assert.equal((await login("right-password", "203.0.113.1")).status, 200);
});

sqliteTest("an unknown email takes the same work as a known one", async (t) => {
  const { login } = await open();
  const scrypt = t.mock.method(crypto, "timingSafeEqual");
  await login("wrong", "203.0.113.1");
  await login("wrong", "203.0.113.1", "nobody@example.com");
  assert.equal(scrypt.mock.callCount(), 2);
});

for (const [what, method, body] of [["a new password", "PATCH", { password: "another-password" }], ["deactivating", "PATCH", { is_active: false }], ["deleting", "DELETE", undefined]]) {
  sqliteTest(`${what} signs the User out on every device, also after they are active again`, async () => {
    const { call, login, me } = await open();
    const { token } = (await login("right-password", "203.0.113.1")).body;
    assert.equal(await me(token), 200);
    assert.ok((await call(method, `/admin/users/${CO_EDITOR}`, body)).status < 300);
    await call("PATCH", `/admin/users/${CO_EDITOR}`, { is_active: true });
    assert.equal(await me(token), 401);
  });
}

sqliteTest("a new name leaves the User signed in", async () => {
  const { call, login, me } = await open();
  const { token } = (await login("right-password", "203.0.113.1")).body;
  assert.equal((await call("PATCH", `/admin/users/${CO_EDITOR}`, { display_name: "Ben" })).status, 200);
  assert.equal(await me(token), 200);
});
