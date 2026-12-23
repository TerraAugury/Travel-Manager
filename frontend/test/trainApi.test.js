// A new app on a server that does not know trains yet, for the minutes between the two deployments.
import test from "node:test";
import assert from "node:assert/strict";
import { listTrains } from "../src/api.js";

function answer(t, status, text) {
  t.mock.method(globalThis, "fetch", async () => ({ ok: status < 400, status, text: async () => text }));
}

test("a server without trains has none, instead of looking like no connection", async (t) => {
  answer(t, 404, "404 Not Found");
  assert.deepEqual(await listTrains("tok", "t1"), []);
});

test("any other failure is one", async (t) => {
  for (const [status, text] of [[500, '{"error":"x"}'], [401, '{"error":"x"}'], [404, '{"error":"Trip not found."}']]) {
    answer(t, status, text);
    await assert.rejects(listTrains("tok", "t1"), { status });
  }
});
