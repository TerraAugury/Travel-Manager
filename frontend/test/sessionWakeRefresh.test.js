import test from "node:test";
import assert from "node:assert/strict";
import { bindWakeRefreshPing, createWakeRefreshPing } from "../src/sessionWakeRefresh.js";
import { setToken } from "../src/state.js";

function mockFetch() {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return { ok: true, text: async () => "{}" }; };
  return calls;
}

test("createWakeRefreshPing posts refresh with bearer token", async () => {
  const calls = mockFetch();
  setToken("token-1");
  const ping = createWakeRefreshPing();
  assert.equal(await ping(), true);
  assert.equal(calls[0].url, "/api/auth/refresh");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.credentials, "include");
  assert.equal(calls[0].options.headers.Authorization, "Bearer token-1");
});

test("createWakeRefreshPing throttles frequent pings", async () => {
  const calls = mockFetch();
  let now = 1000;
  const ping = createWakeRefreshPing({
    now: () => now,
    throttleMs: 10_000
  });
  assert.equal(await ping(), true);
  now += 1000;
  assert.equal(await ping(), false);
  assert.equal(calls.length, 1);
  now += 10_000;
  assert.equal(await ping(), true);
  assert.equal(calls.length, 2);
});

test("bindWakeRefreshPing registers focus and visibility listeners", () => {
  const handlers = {};
  const win = {
    addEventListener(type, cb) { handlers[`w_${type}`] = cb; },
    removeEventListener(type) { delete handlers[`w_${type}`]; }
  };
  const doc = {
    visibilityState: "hidden",
    addEventListener(type, cb) { handlers[`d_${type}`] = cb; },
    removeEventListener(type) { delete handlers[`d_${type}`]; }
  };
  let calls = 0;
  const cleanup = bindWakeRefreshPing(() => { calls += 1; }, { win, doc });
  handlers.w_focus();
  assert.equal(calls, 1);
  handlers.d_visibilitychange();
  assert.equal(calls, 1);
  doc.visibilityState = "visible";
  handlers.d_visibilitychange();
  assert.equal(calls, 2);
  cleanup();
  assert.equal(typeof handlers.w_focus, "undefined");
  assert.equal(typeof handlers.d_visibilitychange, "undefined");
});
