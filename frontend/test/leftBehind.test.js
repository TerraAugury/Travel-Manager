// What stays on a phone, and what the headers and the page allow, for someone who should no longer see the Trips.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { settle } from "./fakeApp.js";
import { net, openApp, signedInDevice, signInFormShown } from "./fakeDevice.js";
import { timeNow } from "../src/insightsModules/todayFlightCard.js";

const { getState } = await import("../src/state.js");

beforeEach(signedInDevice);

test("after the server ended the session, nothing stays to be read offline", async () => {
  net.session = false;
  await openApp();
  assert.equal(signInFormShown(), true);
  net.mode = "down";
  await openApp();
  assert.deepEqual([signInFormShown(), getState().trips.length, getState().flights.length], [true, 0, 0]);
});

test("live flight times go with it, also when the refusal comes at the start", async () => {
  window.localStorage.setItem("tm.today.live.v1:u1", "LH1");
  net.session = false;
  await openApp();
  await settle();
  assert.equal(window.localStorage.getItem("tm.today.live.v1:u1"), null);
});

test("an old token in a second window deletes nothing while the login is still good", async () => {
  const send = globalThis.fetch;
  globalThis.fetch = async (url, options) => (options?.headers?.Authorization === "Bearer old"
    ? { ok: false, status: 401, text: async () => '{"error":"Invalid or expired token."}' } : send(url, options));
  await openApp("old");
  await settle();
  globalThis.fetch = send;
  net.mode = "down";
  await openApp();
  assert.deepEqual([signInFormShown(), getState().flights.length], [false, 1]);
});

test("a live time from the server is text, never markup", () => {
  assert.doesNotMatch(timeNow("2026-01-01T<img src=x onerror=1>", "2026-01-01T10:00"), /<img/);
});

test("the headers keep forms, frames and base addresses at home, and the connection encrypted", () => {
  const headers = readFileSync(new URL("../_headers", import.meta.url), "utf8");
  for (const rule of ["base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'", "object-src 'none'", "Strict-Transport-Security: max-age="]) assert.ok(headers.includes(rule), rule);
});
