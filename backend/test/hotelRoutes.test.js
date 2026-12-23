import test from "node:test";
import assert from "node:assert/strict";
import { registerHotelRoutes } from "../src/routes/hotels.js";

function appMock() {
  const routes = new Map();
  return {
    routes,
    get(path, handler) { routes.set(`GET ${path}`, handler); },
    post(path, handler) { routes.set(`POST ${path}`, handler); },
    patch(path, handler) { routes.set(`PATCH ${path}`, handler); },
    delete(path, handler) { routes.set(`DELETE ${path}`, handler); }
  };
}

function cMock({ headers = {} } = {}) {
  return {
    req: {
      header(name) { return headers[name.toLowerCase()] ?? null; },
      param() { return null; },
      async json() { return null; }
    },
    json(data, status = 200) { return { data, status }; }
  };
}

test("GET /api/hotels/catalog returns accessible hotel names", async () => {
  const app = appMock();
  registerHotelRoutes(app, {
    allowDevHeaderAuth: false,
    tripsRepository: { async getById() { return null; } },
    passengersRepository: {
      async listPassengersForHotel() { return []; },
      async ensureByNames() { return []; },
      async linkToTrip() {},
      async linkToHotel() {},
      async replaceHotelLinks() {}
    },
    hotelsRepository: {
      async listAccessibleNames(userId) {
        assert.equal(userId, "user-1");
        return ["Hilton", "Marriott"];
      }
    },
    usersRepository: {
      async findActiveById(id) { return { id, email: "a@b.com", role: "user" }; }
    },
    sessionsRepository: {
      async findActiveByToken(token) { return token === "token-1" ? { user_id: "user-1" } : null; }
    }
  });

  const handler = app.routes.get("GET /api/hotels/catalog");
  const result = await handler(cMock({ headers: { authorization: "Bearer token-1" } }));
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.items, ["Hilton", "Marriott"]);
});
