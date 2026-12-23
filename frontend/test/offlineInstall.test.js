// The service worker of the installed app, when a new version arrives.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

test("a new version fetches every file anew, also where the browser may keep files for hours", async () => {
  const stored = [];
  const on = {};
  class Request { constructor(url, { cache = "default" } = {}) { Object.assign(this, { url, cache }); } }
  vm.runInNewContext(readFileSync(new URL("../sw.js", import.meta.url), "utf8"), {
    Request,
    caches: { open: async () => ({ addAll: async (files) => stored.push(...files) }) },
    self: { addEventListener: (type, listener) => { on[type] = listener; }, skipWaiting() {} }
  });
  let installed;
  on.install({ waitUntil: (work) => { installed = work; } });
  await installed;
  assert.ok(stored.some((file) => (file.url || file) === "/src/render.js"));
  assert.deepEqual(stored.filter(({ cache }) => cache !== "no-cache"), []);
});
