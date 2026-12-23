// The website passes /api on to the Worker through a binding: the Worker has no address of its own.
import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/api/[[path]].js";

test("API requests go to the Worker untouched, and its answer comes back", async () => {
  const seen = [];
  const answer = new Response("{}", { status: 401 });
  const request = new Request("https://app.example/api/trips?x=1", {
    method: "POST", body: "{}", headers: { cookie: "tm_session=t", "cf-connecting-ip": "203.0.113.7" }
  });
  const env = { API: { fetch: async (sent) => { seen.push(sent); return answer; } } };
  assert.equal(await onRequest({ request, env }), answer);
  assert.equal(seen[0], request);
});

test("without the binding the request fails instead of showing the app", () => {
  assert.throws(() => onRequest({ request: new Request("https://app.example/api/trips"), env: {} }));
});
