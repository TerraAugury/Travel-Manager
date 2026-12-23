import { withUser } from "../auth/requestUser.js";
import { sendError } from "../http/responses.js";
import { toTrimmedString } from "../http/validation.js";
import { verifyPassword } from "../security/passwords.js";
import { checkRateLimit, forgetRateLimit, loginLimitKey } from "../security/rateLimiter.js";
import { generateAuthToken } from "../security/tokens.js";

const SESSION_MAX_AGE_SECONDS = 2592000;
// Matches no password. Checked for an unknown email, or the faster answer would tell that it is unknown.
const NO_PASSWORD = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

function sessionCookie(c, token, maxAgeSeconds = SESSION_MAX_AGE_SECONDS) {
  const secure = c.req.url?.startsWith("https") ?? false;
  const attrs = `HttpOnly; ${secure ? "Secure; " : ""}SameSite=Lax; Max-Age=${maxAgeSeconds}; Path=/`;
  c.header("Set-Cookie", `tm_session=${token}; ${attrs}`);
}

function parseLoginBody(body) {
  const email = toTrimmedString(body?.email, {
    field: "email",
    required: true,
    max: 255
  });
  if (email.error) return { error: email.error };
  const password = toTrimmedString(body?.password, {
    field: "password",
    required: true,
    max: 1024
  });
  if (password.error) return { error: password.error };

  return {
    value: {
      email: email.value.toLowerCase(),
      password: password.value
    }
  };
}

export async function registerAuthRoutes(app, deps) {
  const {
    usersRepository,
    sessionsRepository,
    authLoginRateLimitWindowMs = 60 * 60 * 1000,
    authLoginRateLimitMaxAttempts = 5
  } = deps;

  app.post("/api/auth/login", async (c) => {
    const parsed = parseLoginBody(await c.req.json());
    if (parsed.error) return sendError(c, 400, parsed.error);

    const { email } = parsed.value;
    // For the account, from all addresses together: whoever tries passwords has many addresses.
    const limitKey = loginLimitKey(email);
    const limit = await checkRateLimit(c.env.DB, limitKey, authLoginRateLimitMaxAttempts, authLoginRateLimitWindowMs);
    if (!limit.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((limit.resetAt - Date.now()) / 1000)
      );
      c.header("Retry-After", String(retryAfterSeconds));
      return sendError(c, 429, "Too many login attempts. Please try again later.");
    }

    const user = await usersRepository.findAuthByEmail(email);
    const matches = await verifyPassword(parsed.value.password, user?.is_active ? user.password_hash : NO_PASSWORD);
    if (!user?.is_active || !matches) return sendError(c, 401, "Invalid email or password.");
    await forgetRateLimit(c.env.DB, limitKey); // only wrong passwords count

    const token = generateAuthToken();
    const session = await sessionsRepository.create({ userId: user.id, token });

    sessionCookie(c, token);

    return c.json({
      token,
      expiresAt: session.expires_at,
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        role: user.role
      }
    });
  });

  app.get("/api/auth/me", withUser(deps, async (c, user, token) => {
    return c.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        role: user.role
      }
    });
  }));

  app.post("/api/auth/refresh", withUser(deps, async (c, user, token) => {
    if (!token) return c.json({ error: "Missing bearer token." }, 401);
    const session = await sessionsRepository.refreshToken(token);
    if (!session) return c.json({ error: "Invalid or expired token." }, 401);
    sessionCookie(c, token);
    return c.json({
      token,
      expiresAt: session.expires_at
    });
  }));

  app.post("/api/auth/logout", withUser(deps, async (c, user, token) => {
    if (token) {
      await sessionsRepository.revokeToken(token);
    }
    sessionCookie(c, "", 0);
    return c.json({ ok: true });
  }));
}
