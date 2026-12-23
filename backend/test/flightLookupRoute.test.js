import test from "node:test";
import assert from "node:assert/strict";
import { createRateLimitsDbMock } from "./d1RateLimitsMock.js";
import { registerFlightRoutes } from "../src/routes/flights.js";

async function lookup(query) {
  const routes = new Map();
  const ignore = () => {};
  registerFlightRoutes(
    { get: (path, handler) => routes.set(path, handler), post: ignore, patch: ignore, delete: ignore },
    {
      allowDevHeaderAuth: true,
      usersRepository: { findActiveById: async (id) => ({ id, email: "u@example.com", role: "user", is_active: true }) }
    }
  );
  const urls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return { ok: true, json: async () => [{ number: "LH400" }] };
  };
  try {
    const response = await routes.get("/api/flights/lookup")({
      env: { DB: createRateLimitsDbMock(), AERODATABOX_API_KEY: "test-a", FLIGHTERA_API_KEY: "test-f", AVIATIONSTACK_API_KEY: "test-s" },
      req: {
        header: (name) => (name.toLowerCase() === "x-user-id" ? "11111111-1111-4111-8111-111111111111" : undefined),
        query: (name) => query[name]
      },
      json: (data, status = 200) => ({ data, status })
    });
    return { status: response.status, hosts: urls.map((url) => new URL(url).host) };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const flight = { fn: "LH400", date: "2027-03-05" };

test("a lookup that names no provider uses AeroDataBox", async () => {
  assert.deepEqual(await lookup(flight), { status: 200, hosts: ["aerodatabox.p.rapidapi.com"] });
});

test("Flightera can still be chosen", async () => {
  assert.deepEqual(await lookup({ ...flight, provider: "flightera" }), { status: 200, hosts: ["flightera-flight-data.p.rapidapi.com"] });
});

test("AviationStack is refused without calling it", async () => {
  assert.deepEqual(await lookup({ ...flight, provider: "aviationstack" }), { status: 400, hosts: [] });
});
