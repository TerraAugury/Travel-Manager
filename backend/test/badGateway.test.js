// Cloudflare puts its own page in place of a 502, and the app then cannot say what went wrong.
import assert from "node:assert/strict";
import { sqliteTest, openApp } from "./sqliteD1.js";

sqliteTest("a failing flight provider gives a status that reaches the app, with its reason", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: "You are not subscribed to this API." }, { status: 403 }));
  const { call } = await openApp({ env: { AERODATABOX_API_KEY: "k" } });
  const { status, body } = await call("GET", "/flights/lookup?fn=LH1&date=2026-12-25");
  assert.deepEqual([status, body.error], [503, "Upstream error (HTTP 403): You are not subscribed to this API."]);
});
