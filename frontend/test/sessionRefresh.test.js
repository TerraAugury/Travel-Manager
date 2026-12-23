import test from "node:test";
import assert from "node:assert/strict";
import { refreshSessionIfNeeded } from "../src/sessionRefresh.js";

function mockLocalStorage() {
  const store = new Map();
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); }
  };
}

test("refreshSessionIfNeeded refreshes and stores timestamp", async () => {
  const prevWindow = globalThis.window;
  globalThis.window = { localStorage: mockLocalStorage() };
  let calls = 0;
  try {
    const ok = await refreshSessionIfNeeded({ async refresh(token) { calls += 1; assert.equal(token, "token-1"); } }, "token-1");
    assert.equal(ok, true);
    assert.equal(calls, 1);
    assert.ok(Number(globalThis.window.localStorage.getItem("tm_last_refresh")) > 0);
  } finally {
    globalThis.window = prevWindow;
  }
});

test("refreshSessionIfNeeded skips when refreshed in last 24h", async () => {
  const prevWindow = globalThis.window;
  const localStorage = mockLocalStorage();
  localStorage.setItem("tm_last_refresh", String(Date.now()));
  globalThis.window = { localStorage };
  let calls = 0;
  try {
    const ok = await refreshSessionIfNeeded({ async refresh() { calls += 1; } }, "token-1");
    assert.equal(ok, false);
    assert.equal(calls, 0);
  } finally {
    globalThis.window = prevWindow;
  }
});

test("refreshSessionIfNeeded does not update timestamp on failure", async () => {
  const prevWindow = globalThis.window;
  const localStorage = mockLocalStorage();
  globalThis.window = { localStorage };
  try {
    const ok = await refreshSessionIfNeeded({ async refresh() { throw new Error("nope"); } }, "token-1");
    assert.equal(ok, false);
    assert.equal(localStorage.getItem("tm_last_refresh"), null);
  } finally {
    globalThis.window = prevWindow;
  }
});
