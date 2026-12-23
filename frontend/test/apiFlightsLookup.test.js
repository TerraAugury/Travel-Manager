import test from "node:test";
import assert from "node:assert/strict";
import { listFlightsToday, lookupFlight, me, refresh } from "../src/api.js";

function mockFetch({ ok = true, status = 200, body = {} } = {}) {
  const calls = [];
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    return {
      ok,
      status,
      async text() {
        return JSON.stringify(body);
      }
    };
  };
  return calls;
}

test("lookupFlight appends live=1 for live refresh requests", async () => {
  const calls = mockFetch({ body: { ok: true } });
  await lookupFlight("token-1", "LX123", "aerodatabox", "2026-03-05", true);
  assert.equal(calls[0].url, "/api/flights/lookup?fn=LX123&provider=aerodatabox&date=2026-03-05&live=1");
});

test("lookupFlight does not append live when omitted", async () => {
  const calls = mockFetch({ body: { ok: true } });
  await lookupFlight("token-1", "LX123", "aerodatabox", "2026-03-05");
  assert.equal(calls[0].url, "/api/flights/lookup?fn=LX123&provider=aerodatabox&date=2026-03-05");
});

test("lookupFlight surfaces status and resetAt on API errors", async () => {
  mockFetch({
    ok: false,
    status: 429,
    body: {
      error: "Rate limit: flight status may only be refreshed once every 15 minutes.",
      resetAt: 1760000000000
    }
  });
  await assert.rejects(
    () => lookupFlight("token-1", "LX123", "aerodatabox", "2026-03-05", true),
    (error) => {
      assert.equal(error.status, 429);
      assert.equal(error.resetAt, 1760000000000);
      return true;
    }
  );
});

test("listFlightsToday normalizes missing flights payload to an array", async () => {
  mockFetch({ body: { date: "2026-03-05" } });
  const out = await listFlightsToday("token-1");
  assert.deepEqual(out, { date: "2026-03-05", flights: [], liveStatuses: {} });
});

test("listFlightsToday preserves liveStatuses payload", async () => {
  mockFetch({ body: { date: "2026-03-05", flights: [], liveStatuses: { LX123: { status: "On time", lookup: { status: "Scheduled" }, refreshedAt: 1760000000000 } } } });
  const out = await listFlightsToday("token-1");
  assert.equal(out.liveStatuses.LX123.status, "On time");
  assert.equal(out.liveStatuses.LX123.refreshedAt, 1760000000000);
});

test("me returns structured auth payload", async () => {
  const calls = mockFetch({ body: { token: "cookie-token", user: { id: "u1", email: "a@b.com" } } });
  const out = await me();
  assert.equal(calls[0].url, "/api/auth/me");
  assert.equal(out.token, "cookie-token");
  assert.equal(out.user.id, "u1");
});

test("me passes through null user payload without wrapping", async () => {
  const out = await (mockFetch({ body: { token: "cookie-token", user: null } }), me("bearer-token"));
  assert.equal(out.token, "cookie-token");
  assert.equal(out.user, null);
});

test("refresh calls auth refresh endpoint with POST", async () => {
  const calls = mockFetch({ body: { token: "t1", expiresAt: "2099-01-01T00:00:00Z" } });
  const out = await refresh("token-1");
  assert.equal(calls[0].url, "/api/auth/refresh");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(out.token, "t1");
});
