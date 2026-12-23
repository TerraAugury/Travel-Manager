function toLocalDateTime(value) {
  const raw = String(value || "").trim();
  const match = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/.exec(raw);
  return match ? `${match[1]}T${match[2]}` : null;
}

async function throwLookupError(response, notFoundMessage) {
  const status = Number(response?.status || 0);
  let text = "";
  try { text = await response.text(); } catch { text = ""; }
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }
  const message = [payload?.message, payload?.error, payload?.detail, payload?.description, typeof payload === "string" ? payload : "", text]
    .find((value) => typeof value === "string" && value.trim()) || "";
  const lower = message.toLowerCase();
  if (status === 404 || /(not found|no flight|no data|no result|no match)/.test(lower)) {
    throw { status: 404, message: notFoundMessage };
  }
  if (status === 429) throw { status: 429, message: message || "Flight lookup provider is rate-limited." };
  const upstreamDetail = (message || text).slice(0, 300) || "(empty response)";
  throw { status: 502, message: `Upstream error (HTTP ${status || "unknown"}): ${upstreamDetail}` };
}

const AERODATABOX_HOST = "aerodatabox.p.rapidapi.com";

function pick(...values) {
  return values.find((value) => value !== undefined && value !== null && String(value).trim() !== "") ?? null;
}

export function toInt(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function fetchRapidApi(host, path, key) {
  return fetch(`https://${host}${path}`, { headers: { "X-RapidAPI-Key": key, "X-RapidAPI-Host": host } });
}

function readQuota(res) {
  const header = (name) => toInt(typeof res?.headers?.get === "function" ? res.headers.get(`x-ratelimit-requests-${name}`) : null);
  return { remaining: header("remaining"), limit: header("limit"), reset: header("reset") };
}

// The first flight found, with the quota that is left, in the names the Today screen reads.
async function fetchFlight(host, path, key, fn, flightDate) {
  const res = await fetchRapidApi(host, path, key);
  if (!res.ok) await throwLookupError(res, `No flight found for ${fn} on ${flightDate}.`);
  const json = res.status === 204 ? null : await res.json(); // 204: no such flight
  const flight = Array.isArray(json) ? json[0] : null;
  if (!flight) throw { status: 404, message: `No flight found for ${fn} on ${flightDate}.` };
  const { remaining, limit, reset } = readQuota(res);
  return { flight, quota: { rateLimitRequestsRemaining: remaining, rateLimitRequestsLimit: limit, rateLimitRequestsReset: reset } };
}

// { res, raw, quota } of the account's balance.
export async function fetchAeroDataBoxBalance(key) {
  const res = await fetchRapidApi(AERODATABOX_HOST, "/subscriptions/balance", key);
  return { res, raw: await res.text(), quota: readQuota(res) };
}

export async function lookupAeroDataBox(fn, date, key) {
  const flightDate = date || new Date().toISOString().slice(0, 10);
  const path = `/flights/number/${encodeURIComponent(fn)}/${flightDate}`;
  const { flight: f, quota } = await fetchFlight(AERODATABOX_HOST, path, key, fn, flightDate);
  const departure = f.departure || {};
  const arrival = f.arrival || {};
  const departureScheduled = pick(departure?.scheduledTime?.local, departure?.scheduledTime?.utc);
  const arrivalScheduled = pick(arrival?.scheduledTime?.local, arrival?.scheduledTime?.utc);
  const revisedDepartureTime = pick(departure?.revisedTime?.local, departure?.revisedTime?.utc);
  const revisedArrivalTime = pick(arrival?.revisedTime?.local, arrival?.revisedTime?.utc);
  const predictedDepartureTime = pick(departure?.predictedTime?.local, departure?.predictedTime?.utc);
  const predictedArrivalTime = pick(arrival?.predictedTime?.local, arrival?.predictedTime?.utc);
  const runwayDepartureTime = pick(departure?.runwayTime?.local, departure?.runwayTime?.utc);
  const runwayArrivalTime = pick(arrival?.runwayTime?.local, arrival?.runwayTime?.utc);
  return {
    flight_number: f.number || fn,
    status: f.status || null,
    airline: f.airline?.name || null,
    departure_airport_name: departure?.airport?.name || null,
    departure_airport_code: departure?.airport?.iata || null,
    departure_scheduled_local: toLocalDateTime(departure?.scheduledTime?.local) || toLocalDateTime(departureScheduled),
    departure_timezone: pick(departure?.airport?.timeZone, departure?.airport?.timezone),
    arrival_airport_name: arrival?.airport?.name || null,
    arrival_airport_code: arrival?.airport?.iata || null,
    arrival_scheduled_local: toLocalDateTime(arrival?.scheduledTime?.local) || toLocalDateTime(arrivalScheduled),
    arrival_timezone: pick(arrival?.airport?.timeZone, arrival?.airport?.timezone),
    departure_scheduled: departureScheduled,
    arrival_scheduled: arrivalScheduled,
    scheduledTime: pick(departureScheduled, arrivalScheduled),
    revisedDepartureTime,
    revisedArrivalTime,
    predictedDepartureTime,
    predictedArrivalTime,
    runwayDepartureTime,
    runwayArrivalTime,
    revisedTime: pick(revisedDepartureTime, revisedArrivalTime),
    predictedTime: pick(predictedDepartureTime, predictedArrivalTime),
    runwayTime: pick(runwayDepartureTime, runwayArrivalTime),
    terminal: pick(departure?.terminal, arrival?.terminal),
    checkInDesk: pick(departure?.checkInDesk, arrival?.checkInDesk),
    gate: pick(departure?.gate, arrival?.gate),
    baggageBelt: pick(arrival?.baggageBelt, departure?.baggageBelt),
    ...quota
  };
}

export async function lookupFlightera(fn, date, key) {
  const flightDate = date || new Date().toISOString().slice(0, 10);
  const path = `/flight/info?${new URLSearchParams({ flnr: fn, date: flightDate })}`;
  const { flight: f, quota } = await fetchFlight("flightera-flight-data.p.rapidapi.com", path, key, fn, flightDate);
  const departureScheduled = pick(f.scheduled_departure_local, f.scheduled_departure_utc);
  const arrivalScheduled = pick(f.scheduled_arrival_local, f.scheduled_arrival_utc);
  const estimatedDeparture = f.actual_departure_is_estimated ? pick(f.actual_departure_local, f.actual_departure_utc) : null;
  const estimatedArrival = f.actual_arrival_is_estimated ? pick(f.actual_arrival_local, f.actual_arrival_utc) : null;
  const status = pick(
    { sched: "Scheduled", live: "EnRoute", canc: "Cancelled", landed: "Landed", diverted: "Diverted", unknown: "Unknown" }[String(f.status || "").toLowerCase()],
    f.status
  );
  return {
    flight_number: pick(f.flnr, fn),
    status,
    airline: pick(f.airline_name),
    departure_airport_name: pick(f.departure_name),
    departure_airport_code: pick(f.departure_iata),
    departure_scheduled_local: toLocalDateTime(f.scheduled_departure_local) || toLocalDateTime(departureScheduled),
    departure_timezone: pick(f.departure_timezone, f.departure_tz),
    arrival_airport_name: pick(f.arrival_name),
    arrival_airport_code: pick(f.arrival_iata),
    arrival_scheduled_local: toLocalDateTime(f.scheduled_arrival_local) || toLocalDateTime(arrivalScheduled),
    arrival_timezone: pick(f.arrival_timezone, f.arrival_tz),
    departure_scheduled: departureScheduled,
    arrival_scheduled: arrivalScheduled,
    scheduledTime: pick(departureScheduled, arrivalScheduled),
    revisedDepartureTime: null,
    revisedArrivalTime: null,
    predictedDepartureTime: estimatedDeparture,
    predictedArrivalTime: estimatedArrival,
    runwayDepartureTime: null,
    runwayArrivalTime: null,
    revisedTime: null,
    predictedTime: pick(estimatedDeparture, estimatedArrival),
    runwayTime: null,
    terminal: pick(f.departure_terminal, f.arrival_terminal),
    checkInDesk: pick(f.departure_checkin),
    gate: pick(f.departure_gate, f.arrival_gate),
    baggageBelt: pick(f.arrival_baggage),
    ...quota
  };
}
