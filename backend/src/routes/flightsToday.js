import { withUser } from "../auth/requestUser.js";
import { fetchAeroDataBoxBalance, toInt } from "../services/flightProviders.js";
import { sharedTripAccessWhere } from "../repositories/sharedAccessSql.js";

const ACCESSIBLE_TRIPS_WHERE = sharedTripAccessWhere({ tripAlias: "t", userParam: "$1" });

const LIST_TODAY_FLIGHTS_SQL = `SELECT
  fr.id,
  fr.trip_id,
  t.name AS trip_name,
  fr.flight_number,
  fr.airline,
  fr.departure_airport_code,
  fr.departure_airport_name,
  fr.arrival_airport_code,
  fr.arrival_airport_name,
  fr.departure_scheduled,
  fr.departure_scheduled_local,
  fr.arrival_scheduled,
  fr.arrival_scheduled_local,
  COALESCE(group_concat(DISTINCT p.name), '') AS passenger_names_csv
FROM flight_records fr
JOIN trips t ON t.id = fr.trip_id
LEFT JOIN flight_passengers fp ON fp.flight_record_id = fr.id
LEFT JOIN trip_passengers tp ON tp.trip_id = t.id AND tp.passenger_id = fp.passenger_id
LEFT JOIN passengers p ON p.id = tp.passenger_id
WHERE ${ACCESSIBLE_TRIPS_WHERE}
  AND (
    DATE(fr.departure_scheduled) = DATE('now')
    OR DATE(fr.arrival_scheduled) = DATE('now')
  )
GROUP BY
  fr.id,
  fr.trip_id,
  t.name,
  fr.flight_number,
  fr.airline,
  fr.departure_airport_code,
  fr.departure_airport_name,
  fr.arrival_airport_code,
  fr.arrival_airport_name,
  fr.departure_scheduled,
  fr.departure_scheduled_local,
  fr.arrival_scheduled,
  fr.arrival_scheduled_local
ORDER BY COALESCE(fr.departure_scheduled_local, fr.departure_scheduled, fr.arrival_scheduled_local, fr.arrival_scheduled, fr.created_at), fr.created_at`;
const LIST_LIVE_STATUS_SQL = `SELECT
  flight_number,
  status_text,
  lookup_json,
  refreshed_at
FROM live_flight_status
WHERE user_id = $1`;

function toPassengerNames(csv) {
  if (!csv) return [];
  return String(csv)
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b));
}

function parseLookup(raw) {
  try { return JSON.parse(String(raw || "")); } catch { return null; }
}

function toLiveMap(rows) {
  const map = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = String(row?.flight_number || "").trim().toUpperCase();
    const lookup = parseLookup(row?.lookup_json);
    if (!key || !lookup) continue;
    map.set(key, {
      status: String(row?.status_text || ""),
      lookup,
      refreshedAt: Number(row?.refreshed_at || 0) || null
    });
  }
  return map;
}
function liveMapToObject(liveByFlight) { return Object.fromEntries([...liveByFlight.entries()].map(([flightNumber, value]) => [flightNumber, value])); }

function toFlight(row, liveByFlight) {
  const base = {
    id: row.id,
    tripId: row.trip_id,
    tripName: row.trip_name,
    flightNumber: row.flight_number,
    airline: row.airline,
    departureCode: row.departure_airport_code,
    departureAirportName: row.departure_airport_name,
    arrivalCode: row.arrival_airport_code,
    arrivalAirportName: row.arrival_airport_name,
    departureScheduled: row.departure_scheduled,
    departureScheduledLocal: row.departure_scheduled_local,
    arrivalScheduled: row.arrival_scheduled,
    arrivalScheduledLocal: row.arrival_scheduled_local,
    passengerNames: toPassengerNames(row.passenger_names_csv)
  };
  const live = liveByFlight?.get(String(row?.flight_number || "").trim().toUpperCase());
  if (!live) return base;
  return {
    ...base,
    liveStatus: live.status || null,
    liveLookup: live.lookup,
    liveRefreshedAt: live.refreshedAt
  };
}

function toJsonOrText(raw) {
  const text = String(raw || "").trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text.slice(0, 500);
  }
}

export function registerFlightsTodayRoutes(app, deps) {
  const { pool } = deps;
  for (const base of ["", "/api"]) {
    const path = (suffix) => `${base}${suffix}`;
    app.get(path("/flights/today"), withUser(deps, async (c, user) => {
      const result = await pool.query(LIST_TODAY_FLIGHTS_SQL, [user.id]);
      const liveStatus = await pool.query(LIST_LIVE_STATUS_SQL, [user.id]);
      const liveByFlight = toLiveMap(liveStatus.rows);
      const date = new Date().toISOString().slice(0, 10);
      return c.json({
        date,
        flights: result.rows.map((row) => toFlight(row, liveByFlight)),
        liveStatuses: liveMapToObject(liveByFlight)
      });
    }));

    app.get(path("/flights/aerodatabox/balance"), withUser(deps, async (c) => {
      const key = c.env?.AERODATABOX_API_KEY;
      if (!key) return c.json({ error: "Flight lookup not configured on this server." }, 503);

      const { res, raw, quota } = await fetchAeroDataBoxBalance(key);
      if (!res.ok) {
        return c.json({
          error: "Could not load AeroDataBox balance.",
          upstreamStatus: res.status,
          upstreamBody: toJsonOrText(raw)
        }, 502);
      }
      const json = toJsonOrText(raw) || {};
      return c.json({
        creditsRemaining: toInt(json?.creditsRemaining),
        lastRefilledUtc: json?.lastRefilledUtc || null,
        lastDeductedUtc: json?.lastDeductedUtc || null,
        requestsRemaining: quota.remaining,
        requestsLimit: quota.limit,
        requestsReset: quota.reset
      });
    }));
  }
}
