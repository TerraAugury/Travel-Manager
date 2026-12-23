// What the app asks about trains: stations, journeys and live status. The answers come from Transitous.
import { withUser } from "../auth/requestUser.js";
import { sendError } from "../http/responses.js";
import { isUuid } from "../http/validation.js";
import { checkRateLimit } from "../security/rateLimiter.js";
import { isLocalTime, isTimeZone } from "../services/localTime.js";
import { hasPlaces, lookUpLive } from "../services/trainLive.js";

const WINDOW_MS = 15 * 60 * 1000;
const LIMITS = { search: 60, stations: 300, live: 60 };
const LIVE_FRESH_MS = 2 * 60 * 1000;

function toPlace(text) {
  const match = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(text || "");
  const [latitude, longitude] = match ? [Number(match[1]), Number(match[2])] : [];
  return match && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

export function registerTrainLookupRoutes(app, deps) {
  const { transitous, trainsRepository, d1 } = deps;

  const lookup = (handler) => withUser(deps, async (c, user) => {
    if (!transitous) return sendError(c, 503, "Train search is not set up on this server.");
    try {
      return await handler(c, user);
    } catch (error) {
      if (error?.status === 502) return sendError(c, 502, error.message);
      throw error;
    }
  });
  const limited = (what, handler) => lookup(async (c, user) => {
    const { allowed, resetAt } = await checkRateLimit(d1, `trains:${what}:${user.id}`, LIMITS[what], WINDOW_MS);
    return allowed ? handler(c, user) : c.json({ error: "Too many searches. Try again in a few minutes.", resetAt }, 429);
  });

  for (const base of ["", "/api"]) {
    app.get(`${base}/trains/stations`, limited("stations", async (c) => {
      const at = c.req.query("at");
      if (at !== undefined) {
        const place = toPlace(at);
        if (!place) return sendError(c, 400, "at must be latitude,longitude.");
        const station = await transitous.stationAt(place.latitude, place.longitude);
        return c.json({ items: station ? [station] : [] });
      }
      const text = (c.req.query("q") || "").trim();
      if (text.length < 2 || text.length > 80) return sendError(c, 400, "q must have 2 to 80 characters.");
      return c.json({ items: await transitous.findStations(text) });
    }));

    app.get(`${base}/trains/search`, limited("search", async (c) => {
      const { date, time, tz: timezone, cursor = "" } = c.req.query();
      const [from, to] = [toPlace(c.req.query("from")), toPlace(c.req.query("to"))];
      if (!from || !to) return sendError(c, 400, "from and to must be latitude,longitude.");
      if (!isLocalTime(`${date}T${time}`)) return sendError(c, 400, "date and time must be YYYY-MM-DD and HH:mm.");
      if (!isTimeZone(timezone)) return sendError(c, 400, "tz must be a valid timezone identifier.");
      if (cursor.length > 500) return sendError(c, 400, "cursor is invalid.");
      return c.json(await transitous.searchTrains({ from, to, date, time, timezone, cursor }));
    }));

    app.post(`${base}/trips/:tripId/trains/:id/live`, limited("live", async (c, user) => {
      const { tripId, id } = c.req.param();
      if (!isUuid(tripId) || !isUuid(id)) return sendError(c, 400, "Invalid tripId or trainId.");
      const row = await trainsRepository.find({ id, tripId, userId: user.id });
      if (!row) return sendError(c, 404, "Train not found.");
      if (!hasPlaces(row)) return sendError(c, 400, "This train has no station location, so there is no live status.");
      if (row.live_json && Date.now() - row.live_at < LIVE_FRESH_MS) return c.json({ live: JSON.parse(row.live_json), liveAt: row.live_at });
      const { live, providerTripIds } = await lookUpLive(transitous, row);
      const liveAt = Date.now();
      const saved = await trainsRepository.saveLive(row, { live, liveAt, providerTripIds });
      if (!saved) return sendError(c, 409, "This train was just changed. Refresh it again.");
      return c.json({ live, liveAt });
    }));
  }
}
