import test from "node:test";
import assert from "node:assert/strict";
import { renderTripEvents } from "../src/tripEventTiles.js";
import { renderUpcomingScreen } from "../src/insightsModules/upcomingScreen.js";
import { buildDailyCountryMap, buildMonthSummary } from "../src/insightsModules/daycountScreen.js";
import { dedupeFlightsForMap, getPassengerFlights } from "../src/insightsModules/flightUtils.js";
import { setShowPastTrips } from "../src/state.js";

const SIN_FRA = {
  id: "f1", flight_number: "SQ26", pnr: "ABC123", passenger_names: ["A", "B"], created_at: "2026-05-01 08:00:00",
  departure_airport_code: "SIN", departure_scheduled: "2027-01-09T17:00:00.000Z", departure_scheduled_local: "2027-01-10T01:00", departure_timezone: "Asia/Singapore",
  arrival_airport_code: "FRA", arrival_scheduled: "2027-01-10T06:00:00.000Z", arrival_scheduled_local: "2027-01-10T07:00", arrival_timezone: "Europe/Berlin"
};
const FRA_JFK = {
  id: "f2", flight_number: "LH400", pnr: "ABC123", passenger_names: ["A"], created_at: "2026-05-01 08:00:00",
  departure_airport_code: "FRA", departure_scheduled: "2027-01-10T09:00:00.000Z", departure_scheduled_local: "2027-01-10T10:00", departure_timezone: "Europe/Berlin",
  arrival_airport_code: "JFK", arrival_scheduled: "2027-01-10T18:00:00.000Z", arrival_scheduled_local: "2027-01-10T13:00", arrival_timezone: "America/New_York"
};

function side(row, name) {
  return { iata: row[`${name}_airport_code`], scheduled: row[`${name}_scheduled`], scheduledLocal: row[`${name}_scheduled_local`], timezone: row[`${name}_timezone`] };
}
function exported(...rows) {
  const records = rows.map((row) => ({
    id: row.id, pnr: row.pnr, paxNames: row.passenger_names, createdAt: row.created_at,
    route: { flightNumber: row.flight_number, departure: side(row, "departure"), arrival: side(row, "arrival") }
  }));
  return [{ id: "t1", records }];
}
function listEl() {
  return { innerHTML: "", querySelectorAll() { return []; } };
}
function tripsHtml(rows) {
  const previous = globalThis.document;
  const list = listEl();
  globalThis.document = { getElementById: (id) => (id === "trip-events-list" ? list : null) };
  try { renderTripEvents({ flights: rows }); } finally { globalThis.document = previous; }
  return list.innerHTML;
}
function upcomingHtml(rows, showPast = true) {
  setShowPastTrips(showPast);
  const list = listEl();
  renderUpcomingScreen({
    trips: exported(...rows), upcomingState: { passenger: "" },
    els: { "upcoming-list": list, "upcoming-empty": { classList: { add() {}, remove() {} } } }
  });
  return list.innerHTML;
}
const chipsPerPass = (html) => html.split("<summary").slice(1).map((pass) => [...pass.split("</summary>")[0].matchAll(/passenger-chip">([^<]*)</g)].map((m) => m[1]));

for (const [name, html] of [["Trips", tripsHtml], ["Upcoming", upcomingHtml]]) {
  test(`${name} shows a flight at its local time on its local day`, () => {
    const out = html([SIN_FRA]);
    assert.match(out, /10 Jan 2027/i);
    assert.match(out, /flight-time">01:00</);
    assert.doesNotMatch(out, /9 Jan 2027|17:00/i);
  });

  test(`${name} gives people on different flights their own pass`, () => {
    const out = html([SIN_FRA, FRA_JFK]);
    assert.deepEqual(chipsPerPass(out).sort(), [["A"], ["B"]]);
  });

  test(`${name} shows true total duration and Layover`, () => {
    const out = html([SIN_FRA, FRA_JFK]);
    assert.match(out, /1 stop.*25h 00m/s);
    assert.match(out, /Layover 3h 00m in FRA/);
  });
}

test("Trips lists a flight saved without a departure time last", () => {
  const out = tripsHtml([{ id: "f9", flight_number: "XX1", departure_scheduled: null, created_at: "2026-05-01 08:00:00" }, SIN_FRA]);
  assert.match(out, /10 Jan 2027.*No departure date.*XX1/s);
});

test("Upcoming keeps today's flights and drops yesterday's, by local day", () => {
  const pad = (n) => String(n).padStart(2, "0");
  const localDay = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const on = (id, day) => ({ ...SIN_FRA, id, pnr: "", flight_number: id, departure_scheduled_local: `${day}T00:05`, departure_scheduled: `${day}T00:05:00.000Z` });
  const out = upcomingHtml([on("TODAY", localDay(0)), on("YESTERDAY", localDay(-1))], false);
  assert.match(out, /day-head">Today, /);
  assert.match(out, /TODAY/);
  assert.doesNotMatch(out, /YESTERDAY/);
});

test("Country Days switch on the local departure day", () => {
  const days = buildDailyCountryMap(exported(SIN_FRA), "A")[2027];
  assert.equal(days["2027-01-09"], "Singapore");
  assert.equal(days["2027-01-10"], "Germany");
});

test("Country Days count each day once when a flight crosses the date line backwards", () => {
  const nrtLax = { ...SIN_FRA, departure_airport_code: "NRT", departure_scheduled: "2027-01-10T15:30:00.000Z", departure_scheduled_local: "2027-01-11T00:30", arrival_airport_code: "LAX" };
  const laxMex = { ...FRA_JFK, departure_airport_code: "LAX", departure_scheduled: "2027-01-11T03:00:00.000Z", departure_scheduled_local: "2027-01-10T19:00", arrival_airport_code: "MEX" };
  const summary = buildMonthSummary(exported(laxMex, nrtLax), "A")[2027];
  assert.equal(Object.values(summary).flat().reduce((a, b) => a + b, 0), 365);
  assert.equal(summary.Mexico[11], 31);
});

test("Map counts one flight once when only one copy has a UTC time", () => {
  const formEntered = { ...SIN_FRA, id: "f3", passenger_names: ["C"], departure_scheduled: "2027-01-10T01:00:00.000Z" };
  const flights = dedupeFlightsForMap(getPassengerFlights(exported(SIN_FRA, formEntered), null));
  assert.deepEqual(flights.map((f) => f.paxNames), [["A", "B", "C"]]);
});
