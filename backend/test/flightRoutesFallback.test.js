import test from "node:test";
import assert from "node:assert/strict";
import { registerFlightRoutes } from "../src/routes/flights.js";

function appMock() {
  const routes = new Map();
  return {
    routes,
    get(path, handler) { routes.set(`GET ${path}`, handler); },
    post() {},
    patch() {},
    delete() {}
  };
}

function cMock({ headers = {}, query = {} } = {}) {
  return {
    req: {
      header(name) { return headers[name.toLowerCase()] ?? null; },
      query(name) { return query[name] ?? null; },
      param() { return null; },
      async json() { return null; }
    },
    json(data, status = 200) { return { data, status }; }
  };
}

test("GET /api/flights/by-number returns latest saved route", async () => {
  const app = appMock();
  registerFlightRoutes(app, {
    allowDevHeaderAuth: false,
    pool: { async query() { return { rows: [], rowCount: 0 }; } },
    tripsRepository: { async getById() { return null; } },
    passengersRepository: { async listPassengersForFlight() { return []; }, async ensureByNames() { return []; }, async linkToTrip() {}, async linkToFlight() {}, async replaceFlightLinks() {} },
    flightsRepository: {
      async findLatestRouteByNumber(fn) {
        return { flight_number: fn, departure_airport_code: "FRA", arrival_airport_code: "HAM" };
      }
    },
    usersRepository: { async findActiveById(id) { return { id, email: "u@example.com", role: "user", is_active: true }; } },
    sessionsRepository: { async findActiveByToken() { return { id: "s1", user_id: "u1" }; } }
  });

  const handler = app.routes.get("GET /api/flights/by-number");
  const result = await handler(cMock({ headers: { authorization: "Bearer token" }, query: { fn: "LH123" } }));
  assert.equal(result.status, 200);
  assert.equal(result.data.flight_number, "LH123");
  assert.equal(result.data.source, "database");
});
