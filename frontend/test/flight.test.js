import test from "node:test";
import assert from "node:assert/strict";
import { compareFlights, elapsed, flightsFromTrips, toFlight } from "../src/flight.js";

const ROW = {
  id: "f1", flight_number: "SQ26", airline: "Singapore Airlines", pnr: " ABC123 ", passenger_names: ["Alice", "Alice", " Bob "],
  departure_airport_code: "SIN", departure_airport_name: "Changi", arrival_airport_code: "FRA", arrival_airport_name: "Frankfurt",
  departure_scheduled: "2027-01-09T17:00:00.000Z", departure_scheduled_local: "2027-01-10T01:00", departure_timezone: "Asia/Singapore",
  arrival_scheduled: "2027-01-10T06:00:00.000Z", arrival_scheduled_local: "2027-01-10T07:00", arrival_timezone: "Europe/Berlin"
};
const RECORD = {
  id: "f1", pnr: "ABC123", flightDate: "2027-01-09", paxNames: ["Alice", "Bob"],
  route: {
    flightNumber: "SQ26", airline: "Singapore Airlines",
    departure: { iata: "SIN", airport: "Changi", scheduled: ROW.departure_scheduled, scheduledLocal: ROW.departure_scheduled_local, timezone: ROW.departure_timezone },
    arrival: { iata: "FRA", airport: "Frankfurt", scheduled: ROW.arrival_scheduled, scheduledLocal: ROW.arrival_scheduled_local, timezone: ROW.arrival_timezone }
  }
};
const at = (code, local, extra = {}) => ({ iata: code, scheduledLocal: local, scheduled: `${local}:00.000Z`, ...extra });
const flight = (departure, arrival, extra = {}) => toFlight({ route: { departure, arrival }, ...extra });

test("an API row and an export record give the same Flight, on its local day and time", () => {
  const fromRow = toFlight(ROW);
  assert.deepEqual(fromRow, toFlight(RECORD));
  assert.equal(fromRow.day, "2027-01-10");
  assert.equal(fromRow.departureTime, "01:00");
  assert.equal(fromRow.arrivalTime, "07:00");
  assert.equal(fromRow.departureInstant, Date.parse("2027-01-09T17:00:00Z"));
  assert.deepEqual(fromRow.passengers, ["Alice", "Bob"]);
});

test("a cached export record without local fields falls back to the scheduled text", () => {
  const cached = flight({ iata: "SIN", scheduled: "2027-01-09T17:00:00.000Z" }, { iata: "FRA", scheduled: "2027-01-10T06:00:00.000Z" });
  assert.equal(cached.day, "2027-01-09");
  assert.equal(cached.departureTime, "17:00");
  assert.equal(elapsed(cached, "departure", cached, "arrival"), 13 * 60);
});

test("a flight without a departure time has no day, only the day it was created", () => {
  const undated = toFlight({ id: "f1", created_at: "2026-05-01 08:00:00", departure_scheduled: null });
  assert.equal(undated.day, "");
  assert.equal(undated.departureTime, "");
  assert.equal(undated.departureInstant, null);
  assert.equal(undated.listDay, "2026-05-01");
  assert.equal(toFlight({ flightDate: "2026-05-04", createdAt: "2026-05-01" }).day, "2026-05-04");
});

test("a form-entered flight gets its true instant from the timezone, not from the Z label", () => {
  const form = flight(at("SIN", "2027-01-10T01:00", { timezone: "Asia/Singapore" }), at("FRA", "2027-07-10T07:00", { timezone: "Europe/Berlin" }));
  assert.equal(form.departureInstant, Date.parse("2027-01-09T17:00:00Z"));
  assert.equal(form.arrivalInstant, Date.parse("2027-07-10T05:00:00Z"));
});

test("an unknown timezone falls back to the scheduled value", () => {
  const form = flight(at("SIN", "2027-01-10T01:00", { timezone: "Not/AZone" }), at("FRA", "2027-01-10T07:00"));
  assert.equal(form.departureInstant, Date.parse("2027-01-10T01:00:00Z"));
  assert.equal(elapsed(form, "departure", form, "arrival"), 6 * 60);
});

test("elapsed uses true time only when both ends have it, else the wall clock", () => {
  const first = flight(at("FRA", "2027-01-10T08:00", { timezone: "Europe/Berlin" }), at("LHR", "2027-01-10T09:00", { timezone: "Europe/London" }));
  const manual = flight(at("LHR", "2027-01-10T11:30"), at("JFK", "2027-01-10T14:30"));
  assert.equal(elapsed(first, "departure", first, "arrival"), 120);
  assert.equal(elapsed(first, "arrival", manual, "departure"), 150);
});

test("flights sort in true order across the date line, and by local time when a timezone is missing", () => {
  const pacific = flight(at("NRT", "2027-01-10T17:00", { timezone: "Asia/Tokyo" }), at("LAX", "2027-01-10T10:00", { timezone: "America/Los_Angeles" }));
  const onward = flight(at("LAX", "2027-01-10T13:00", { timezone: "America/Los_Angeles" }), at("MEX", "2027-01-10T18:00", { timezone: "America/Mexico_City" }));
  assert.deepEqual([onward, pacific].sort(compareFlights), [pacific, onward]);
  const early = flight(at("SIN", "2027-01-10T08:00"), at("BKK", "2027-01-10T09:30"));
  const later = flight(at("BKK", "2027-01-10T12:00", { timezone: "Asia/Bangkok" }), at("FRA", "2027-01-10T18:00"));
  assert.deepEqual([later, early].sort(compareFlights), [early, later]);
});

test("flightsFromTrips keeps the trip id, filters by Passenger and sorts", () => {
  const trips = [{ id: "t1", records: [RECORD, { ...RECORD, id: "f0", paxNames: ["Bob"], route: { ...RECORD.route, departure: at("SIN", "2027-01-01T10:00") } }] }];
  assert.deepEqual(flightsFromTrips(trips).map((f) => f.id), ["f0", "f1"]);
  assert.deepEqual(flightsFromTrips(trips, "Alice").map((f) => [f.tripId, f.id]), [["t1", "f1"]]);
  assert.deepEqual(flightsFromTrips(null), []);
});
