import test from "node:test";
import assert from "node:assert/strict";
import { registerAuthRoutes } from "../src/routes/auth.js";
import { hashPassword } from "../src/security/passwords.js";
import { createRateLimitsDbMock } from "./d1RateLimitsMock.js";

function appMock() {
  const routes = new Map();
  return {
    routes,
    get(path, handler) { routes.set(`GET ${path}`, handler); },
    post(path, handler) { routes.set(`POST ${path}`, handler); }
  };
}

function cMock({ jsonBody = null, headers = {}, env = {} } = {}) {
  const responseHeaders = {};
  return {
    env,
    req: {
      async json() { return jsonBody; },
      header(name) { return headers[name.toLowerCase()] ?? null; }
    },
    header(name, value) { responseHeaders[name] = value; },
    _responseHeaders: responseHeaders,
    json(data, status = 200) { return { data, status }; }
  };
}

test("POST /auth/login returns token for valid credentials", async () => {
  const app = appMock();
  const env = { DB: createRateLimitsDbMock() };
  const passwordHash = await hashPassword("super-secret-pass");
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    usersRepository: {
      async findAuthByEmail() {
        return { id: "u1", email: "a@b.com", display_name: "A", role: "admin", is_active: true, password_hash: passwordHash };
      },
      async findActiveById() { return { id: "u1", email: "a@b.com", display_name: "A", role: "admin" }; }
    },
    sessionsRepository: {
      async create() { return { id: "s1", expires_at: "2099-01-01T00:00:00Z" }; },
      async findActiveByToken() { return { id: "s1", user_id: "u1" }; },
      async revokeToken() { return true; }
    }
  });

  const handler = app.routes.get("POST /api/auth/login");
  const result = await handler(cMock({ env, jsonBody: { email: "a@b.com", password: "super-secret-pass" } }));
  assert.equal(result.status, 200);
  assert.ok(result.data.token);
  assert.equal(result.data.user.email, "a@b.com");
});

test("POST /auth/login rejects invalid credentials", async () => {
  const app = appMock();
  const env = { DB: createRateLimitsDbMock() };
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    usersRepository: { async findAuthByEmail() { return null; }, async findActiveById() { return null; } },
    sessionsRepository: { async create() { return null; }, async findActiveByToken() { return null; }, async revokeToken() { return false; } }
  });

  const handler = app.routes.get("POST /api/auth/login");
  const result = await handler(cMock({ env, jsonBody: { email: "bad@bad.com", password: "wrong-pass" } }));
  assert.equal(result.status, 401);
  assert.match(result.data.error, /Invalid email or password/);
});

test("POST /auth/login applies rate limit", async () => {
  const app = appMock();
  const env = { DB: createRateLimitsDbMock() };
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    authLoginRateLimitWindowMs: 60_000,
    authLoginRateLimitMaxAttempts: 1,
    usersRepository: { async findAuthByEmail() { return null; }, async findActiveById() { return null; } },
    sessionsRepository: { async create() { return null; }, async findActiveByToken() { return null; }, async revokeToken() { return false; } }
  });

  const handler = app.routes.get("POST /api/auth/login");
  const firstCtx = cMock({ env, jsonBody: { email: "a@b.com", password: "bad-pass" } });
  const firstResult = await handler(firstCtx);
  assert.equal(firstResult.status, 401);

  const secondCtx = cMock({ env, jsonBody: { email: "a@b.com", password: "bad-pass" } });
  const secondResult = await handler(secondCtx);
  assert.equal(secondResult.status, 429);
  assert.match(secondResult.data.error, /Too many login attempts/);
  assert.ok(secondCtx._responseHeaders["Retry-After"]);
});

test("GET /auth/me returns user and token from tm_session cookie", async () => {
  const app = appMock();
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    usersRepository: {
      async findAuthByEmail() { return null; },
      async findActiveById() { return { id: "u1", email: "a@b.com", display_name: "A", role: "admin" }; }
    },
    sessionsRepository: {
      async create() { return null; },
      async findActiveByToken(token) { return token === "cookie-token" ? { id: "s1", user_id: "u1" } : null; },
      async revokeToken() { return false; }
    }
  });

  const handler = app.routes.get("GET /api/auth/me");
  const result = await handler(cMock({ headers: { cookie: "tm_session=cookie-token" } }));
  assert.equal(result.status, 200);
  assert.equal(result.data.token, "cookie-token");
  assert.deepEqual(result.data.user, { id: "u1", email: "a@b.com", display_name: "A", role: "admin" });
});

test("GET /auth/me returns 401 when no session token is present", async () => {
  const app = appMock();
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    usersRepository: { async findAuthByEmail() { return null; }, async findActiveById() { return null; } },
    sessionsRepository: { async create() { return null; }, async findActiveByToken() { return null; }, async revokeToken() { return false; } }
  });

  const handler = app.routes.get("GET /api/auth/me");
  const result = await handler(cMock());
  assert.equal(result.status, 401);
  assert.match(result.data.error, /Missing bearer token/i);
});

test("POST /auth/refresh extends session and resets cookie", async () => {
  const app = appMock();
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    usersRepository: {
      async findAuthByEmail() { return null; },
      async findActiveById() { return { id: "u1", email: "a@b.com", display_name: "A", role: "admin" }; }
    },
    sessionsRepository: {
      async create() { return null; },
      async findActiveByToken(token) { return token === "cookie-token" ? { id: "s1", user_id: "u1" } : null; },
      async refreshToken(token) { return token === "cookie-token" ? { id: "s1", expires_at: "2099-01-01T00:00:00Z" } : null; },
      async revokeToken() { return false; }
    }
  });

  const handler = app.routes.get("POST /api/auth/refresh");
  const ctx = cMock({ headers: { cookie: "tm_session=cookie-token" } });
  const result = await handler(ctx);
  assert.equal(result.status, 200);
  assert.equal(result.data.token, "cookie-token");
  assert.equal(result.data.expiresAt, "2099-01-01T00:00:00Z");
  assert.match(ctx._responseHeaders["Set-Cookie"], /tm_session=cookie-token/);
  assert.match(ctx._responseHeaders["Set-Cookie"], /Max-Age=2592000/);
});

test("POST /auth/refresh returns 401 for invalid session", async () => {
  const app = appMock();
  await registerAuthRoutes(app, {
    allowDevHeaderAuth: false,
    usersRepository: { async findAuthByEmail() { return null; }, async findActiveById() { return null; } },
    sessionsRepository: { async create() { return null; }, async findActiveByToken() { return null; }, async refreshToken() { return null; }, async revokeToken() { return false; } }
  });

  const handler = app.routes.get("POST /api/auth/refresh");
  const result = await handler(cMock());
  assert.equal(result.status, 401);
});
