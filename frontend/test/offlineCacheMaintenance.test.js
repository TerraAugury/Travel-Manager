import test from "node:test";
import assert from "node:assert/strict";
import { bindOfflineCacheMaintenance } from "../src/offlineCacheMaintenance.js";

function eventTargetMock(prefix, handlers) {
  return {
    addEventListener(type, cb) { handlers[`${prefix}_${type}`] = cb; },
    removeEventListener(type) { delete handlers[`${prefix}_${type}`]; }
  };
}

test("bindOfflineCacheMaintenance refreshes on visible and SW message", async () => {
  const handlers = {};
  const doc = { visibilityState: "hidden", ...eventTargetMock("d", handlers) };
  const serviceWorker = eventTargetMock("s", handlers);
  const calls = [];
  const cleanup = bindOfflineCacheMaintenance({
    doc,
    serviceWorker,
    refreshFn: async () => { calls.push("refresh"); }
  });
  handlers.d_visibilitychange();
  assert.equal(calls.length, 0);
  doc.visibilityState = "visible";
  handlers.d_visibilitychange();
  await Promise.resolve();
  assert.equal(calls.length, 1);
  handlers.s_message({ data: { type: "tm-offline-cache-refresh" } });
  await Promise.resolve();
  assert.equal(calls.length, 2);
  cleanup();
  assert.equal(typeof handlers.d_visibilitychange, "undefined");
  assert.equal(typeof handlers.s_message, "undefined");
});

test("bindOfflineCacheMaintenance refreshes immediately when already visible", async () => {
  const doc = { visibilityState: "visible", addEventListener() {}, removeEventListener() {} };
  let calls = 0;
  bindOfflineCacheMaintenance({ doc, refreshFn: async () => { calls += 1; } });
  await Promise.resolve();
  assert.equal(calls, 1);
});
