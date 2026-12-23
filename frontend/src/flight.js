// The Flight model: one shape for API rows (snake_case), export records (route.*)
// and the Today payload (camelCase), and one meaning for its times.
//
// - *Local / *Time / day: the airport's wall clock. Use it for every displayed day or time.
//   Without a stored local value (old cached exports) it is the text of `scheduled`.
// - *Instant: true time in ms, for "is it past". `scheduled` alone cannot be trusted: the form
//   sends wall-clock text that the server stamps with Z. *Exact says whether the instant is
//   known; if not, the instant is `scheduled` as stored, the best guess available.

function wallClock(value) {
  const match = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})/.exec(String(value || "").trim());
  return match ? `${match[1]}T${match[2]}` : "";
}

export function isoDay(value) {
  return /^\d{4}-\d{2}-\d{2}/.exec(String(value || "").trim())?.[0] || "";
}

function wallMs(local) {
  return Date.parse(`${local}Z`);
}

const formatters = new Map(); // building one is slow, and every redraw needs them
function formatterFor(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric"
    }));
  }
  return formatters.get(timeZone);
}

function zoneOffsetMs(instant, timeZone) {
  const parts = Object.fromEntries(formatterFor(timeZone).formatToParts(instant).map((part) => [part.type, Number(part.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - instant;
}

function exactInstant(local, scheduled, timeZone) {
  if (!local) return null;
  // An import with an offset stores real UTC, which then differs from the local text.
  const scheduledWall = wallClock(scheduled);
  if (scheduledWall && scheduledWall !== local) return Date.parse(scheduled);
  if (!timeZone) return null;
  try {
    const wall = wallMs(local);
    // Second pass: the offset at the first guess is right except around a clock change.
    return wall - zoneOffsetMs(wall - zoneOffsetMs(wall, timeZone), timeZone);
  } catch {
    return null; // not an IANA timezone
  }
}

// The time part of one side of a flight or train.
export function sideTimes(side, { scheduled = null, storedLocal, timeZone }) {
  const local = wallClock(storedLocal) || wallClock(scheduled);
  const exact = exactInstant(wallClock(storedLocal), scheduled, timeZone);
  const guess = Date.parse(scheduled || local);
  return {
    [`${side}Local`]: local,
    [`${side}Time`]: local.slice(11),
    [`${side}Day`]: local.slice(0, 10) || isoDay(scheduled),
    [`${side}Instant`]: exact ?? (Number.isNaN(guess) ? null : guess),
    [`${side}Exact`]: exact !== null
  };
}

function readSide(source, side) {
  const leg = source?.route?.[side];
  const pick = (snake, camel) => source?.[`${side}_${snake}`] || source?.[`${side}${camel}`];
  const code = leg ? leg.iata : pick("airport_code", "Code");
  const name = leg ? leg.airport : pick("airport_name", "AirportName");
  const scheduled = leg ? leg.scheduled : pick("scheduled", "Scheduled");
  const storedLocal = leg ? leg.scheduledLocal : pick("scheduled_local", "ScheduledLocal");
  const timeZone = leg ? leg.timezone : pick("timezone", "Timezone");
  return {
    [`${side}Code`]: String(code || "").trim().toUpperCase(),
    [`${side}Name`]: String(name || "").trim(),
    ...sideTimes(side, { scheduled, storedLocal, timeZone })
  };
}

export function toFlight(source, tripId = "") {
  const { departureDay, ...departure } = readSide(source, "departure");
  const names = source?.paxNames || source?.passenger_names || source?.passengerNames;
  const day = departureDay || isoDay(source?.flightDate);
  return {
    kind: "flight",
    id: String(source?.id || ""),
    tripId: String(tripId || ""),
    flightNumber: String(source?.route?.flightNumber || source?.flight_number || source?.flightNumber || "").trim(),
    airline: String(source?.route?.airline || source?.airline || "").trim(),
    pnr: String(source?.pnr || "").trim(),
    passengers: [...new Set((Array.isArray(names) ? names : []).map((name) => String(name || "").trim()).filter(Boolean))],
    ...departure,
    ...readSide(source, "arrival"),
    // Local departure day, "" when the flight was saved without one.
    day,
    // Export screens have always listed an undated flight on the day it was created.
    listDay: day || isoDay(source?.createdAt || source?.created_at)
  };
}

// ponytail: mixing exact and wall-clock comparisons is not transitive for flights within hours
// of each other across the date line; storing a timezone on every flight would remove the mix.
export function compareFlights(a, b) {
  if (a.departureExact && b.departureExact) return a.departureInstant - b.departureInstant;
  return (a.departureLocal || a.listDay).localeCompare(b.departureLocal || b.listDay);
}

// Minutes between two ends of flights, e.g. (first, "arrival", next, "departure"). Null if a
// time is missing. With one inexact end both use the wall clock, which is right at one airport.
export function elapsed(from, fromSide, to, toSide) {
  if (!from[`${fromSide}Local`] || !to[`${toSide}Local`]) return null;
  const exact = from[`${fromSide}Exact`] && to[`${toSide}Exact`];
  const ms = exact
    ? to[`${toSide}Instant`] - from[`${fromSide}Instant`]
    : wallMs(to[`${toSide}Local`]) - wallMs(from[`${fromSide}Local`]);
  return Math.floor(ms / 60000);
}

export function flightsFromTrips(trips, passenger = "") {
  return (Array.isArray(trips) ? trips : [])
    .flatMap((trip) => (Array.isArray(trip?.records) ? trip.records : []).map((record) => toFlight(record, trip?.id)))
    .filter((flight) => flight.listDay && (!passenger || flight.passengers.includes(passenger)))
    .sort(compareFlights);
}

// Today's date where the user is, or the date some days later.
export function todayDay(daysLater = 0) {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000 + daysLater * 86400000).toISOString().slice(0, 10);
}
