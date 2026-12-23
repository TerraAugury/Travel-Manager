import { lookupAeroDataBox, lookupFlightera } from "../services/flightProviders.js";
import { withUser } from "../auth/requestUser.js";
import { sendError } from "../http/responses.js";
import { checkRateLimit } from "../security/rateLimiter.js";
import { parseFlightBody } from "./flightBody.js";
import { registerTripRecordRoutes } from "./tripRecordRoutes.js";

const LOOKUPS_PER_HOUR = 60; // each one costs a part of the monthly quota
const LIVE_LOOKUP_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; const LIVE_LOOKUP_RATE_LIMIT_MAX_REQUESTS = 1;
const UPSERT_LIVE_STATUS_SQL = `INSERT INTO live_flight_status (
  user_id,
  flight_number,
  status_text,
  lookup_json,
  refreshed_at,
  updated_at
) VALUES ($1, $2, $3, $4, $5, datetime('now'))
ON CONFLICT(user_id, flight_number) DO UPDATE SET
  status_text = excluded.status_text,
  lookup_json = excluded.lookup_json,
  refreshed_at = excluded.refreshed_at,
  updated_at = datetime('now')`;

export function registerFlightRoutes(app, deps) {
  const { flightsRepository } = deps;
  for (const base of ["", "/api"]) {
    const path = (suffix) => `${base}${suffix}`;

    app.get(path("/flights/lookup"), withUser(deps, async (c, user) => {
      const fn = (c.req.query("fn") || "").trim().toUpperCase().replace(/\s+/g, "");
      if (!fn || !/^[A-Z0-9]{2,8}$/.test(fn)) return sendError(c, 400, "Invalid or missing flight number (fn).");
      const isLiveRefresh = c.req.query("live") === "1";
      if (isLiveRefresh) {
        const limit = await checkRateLimit(
          c.env.DB,
          `lookup:${user.id}:${fn}`,
          LIVE_LOOKUP_RATE_LIMIT_MAX_REQUESTS,
          LIVE_LOOKUP_RATE_LIMIT_WINDOW_MS
        );
        if (!limit.allowed) {
          return c.json({
            error: "Rate limit: flight status may only be refreshed once every 15 minutes.",
            resetAt: limit.resetAt
          }, 429);
        }
      }
      const rawDate = (c.req.query("date") || "").trim();
      if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return sendError(c, 400, "date must be YYYY-MM-DD.");
      const rawProvider = (c.req.query("provider") || "").trim().toLowerCase() || "aerodatabox";
      if (rawProvider !== "aerodatabox" && rawProvider !== "flightera") {
        return sendError(c, 400, "provider must be aerodatabox or flightera.");
      }
      const key = rawProvider === "flightera" ? c.env?.FLIGHTERA_API_KEY : c.env?.AERODATABOX_API_KEY;
      if (!key) return sendError(c, 503, "Flight lookup not configured on this server.");
      const { allowed, resetAt } = await checkRateLimit(c.env.DB, `lookups:${user.id}`, LOOKUPS_PER_HOUR, 60 * 60 * 1000);
      if (!allowed) return c.json({ error: "Too many lookups. Try again later, or enter the flight by hand.", resetAt }, 429);
      try {
        const lookup = rawProvider === "flightera" ? lookupFlightera : lookupAeroDataBox;
        const result = await lookup(fn, rawDate || null, key);
        if (isLiveRefresh) {
          await deps.pool.query(
            UPSERT_LIVE_STATUS_SQL,
            [user.id, fn, String(result?.status || ""), JSON.stringify(result || {}), Date.now()]
          );
        }
        return c.json(result);
      } catch (err) {
        if (err?.status && err?.message) return sendError(c, err.status, err.message);
        const detail = err?.message || err?.cause?.message || String(err || "unknown");
        console.error(`Flight lookup failed [${rawProvider}] ${fn}:`, detail, err?.stack || "");
        return c.json({
          error: `Upstream flight lookup error (${rawProvider}).`,
          provider: rawProvider,
          flight: fn
        }, 502);
      }
    }));

    app.get(path("/flights/by-number"), withUser(deps, async (c) => {
      const fn = (c.req.query("fn") || "").trim().toUpperCase().replace(/\s+/g, "");
      if (!fn || !/^[A-Z0-9]{2,8}$/.test(fn)) return sendError(c, 400, "Invalid or missing flight number (fn).");
      const route = await flightsRepository.findLatestRouteByNumber(fn);
      if (!route) return sendError(c, 404, `No saved route found for ${fn}.`);
      return c.json({ ...route, source: "database" });
    }));
  }
  registerTripRecordRoutes(app, deps, { kind: "flight", repository: flightsRepository, parseBody: parseFlightBody });
}
