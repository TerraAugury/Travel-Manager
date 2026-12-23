import test from "node:test";
import assert from "node:assert/strict";
import { connections, describeConnection, formatDuration } from "../src/connection.js";
import { toFlight } from "../src/flight.js";

function flight(id, dep, arr, passengers, extra = {}) {
  return toFlight({
    id, pnr: "ABC123", passenger_names: passengers,
    departure_airport_code: "FRA", arrival_airport_code: "LHR", arrival_airport_name: "Heathrow",
    departure_scheduled: dep && `${dep}:00Z`, arrival_scheduled: arr && `${arr}:00Z`, ...extra
  });
}
const found = (flights) => connections(flights).map(({ flights: chain, passengers }) => [chain.map(({ id }) => id).join(" "), passengers.join("+")]);
const lhr = { departure_airport_code: "LHR", arrival_airport_code: "JFK" };

test("same PNR and Passenger, on from the airport where the last flight landed: a Connection, in flying order", () => {
  assert.deepEqual(found([
    flight("f2", "2026-02-12T12:15", "2026-02-12T14:00", ["Ben"], lhr),
    flight("f1", "2026-02-12T08:00", "2026-02-12T10:00", ["Ben", "Clara"])
  ]), [["f1 f2", "Ben"]]);
});

test("each Passenger is followed separately, so people under one PNR may part and still have a Layover", () => {
  const first = flight("f1", "2026-06-18T14:20", "2026-06-18T16:35", ["Anna", "Ben", "Clara"]);
  const paris = flight("f2", "2026-06-18T17:15", "2026-06-18T19:20", ["Anna", "Clara"], { ...lhr, arrival_airport_code: "CDG" });
  const hamburg = flight("f3", "2026-06-18T18:00", "2026-06-18T19:40", ["Ben"], { ...lhr, arrival_airport_code: "HAM" });
  assert.deepEqual(found([first, paris, hamburg]), [["f1 f2", "Anna+Clara"], ["f1 f3", "Ben"]]);
});

test("no Connection without a common Passenger, a PNR, or a departure day", () => {
  const first = flight("f1", "2026-02-12T08:00", "2026-02-12T10:00", ["A"]);
  const next = (passengers, extra) => flight("f2", "2026-02-12T12:00", "", passengers, { ...lhr, ...extra });
  assert.equal(found([first, next(["A"])]).length, 1);
  assert.equal(found([first, next(["B"])]).length, 0);
  assert.equal(found([first, next(["A"], { pnr: "" })]).length, 0);
  assert.equal(found([flight("f1", "", "", ["A"]), flight("f2", "", "", ["A"], lhr)]).length, 0);
});

test("a night between two flights is a Layover, up to 24 hours", () => {
  const evening = flight("f1", "2027-01-28T20:10", "2027-01-28T22:05", ["A"]);
  const on = (time) => flight("f2", time, "", ["A"], lhr);
  assert.equal(found([evening, on("2027-01-29T12:30")]).length, 1);
  assert.equal(found([evening, on("2027-01-29T22:05")]).length, 1);
  assert.equal(found([evening, on("2027-01-29T22:06")]).length, 0);
});

test("another airport, a flight back, or one that leaves before the landing is not a Connection", () => {
  const out = flight("f1", "2026-02-12T06:00", "2026-02-12T07:00", ["A"]);
  assert.equal(found([out, flight("f2", "2026-02-12T10:00", "", ["A"], { ...lhr, departure_airport_code: "CDG" })]).length, 0);
  assert.equal(found([out, flight("f2", "2026-02-12T20:00", "", ["A"], { ...lhr, arrival_airport_code: "FRA" })]).length, 0);
  assert.equal(found([out, flight("f2", "2026-02-12T06:30", "", ["A"], lhr)]).length, 0);
});

test("describeConnection gives the total duration and the Layovers", () => {
  const meta = describeConnection([
    flight("f1", "2026-02-12T08:00", "2026-02-12T10:00", ["A"]),
    flight("f2", "2026-02-12T12:35", "2026-02-12T14:00", ["A"], { departure_airport_code: "LHR", arrival_airport_code: "JFK" })
  ]);
  assert.deepEqual(meta, { duration: "6h 00m", layovers: [{ duration: "2h 35m", code: "LHR", airport: "Heathrow" }] });
});

test("formatDuration is empty for missing or non-positive durations", () => {
  assert.equal(formatDuration(65), "1h 05m");
  assert.equal(formatDuration(40), "40m");
  assert.equal(formatDuration(0), "");
  assert.equal(formatDuration(-10), "");
  assert.equal(formatDuration(null), "");
});
