// What the live status of a saved train says, from the whole ride that Transitous gives.
import test from "node:test";
import assert from "node:assert/strict";
import { readLive } from "../src/services/trainLive.js";

const ROW = {
  train_number: "ICE 585", departure_latitude: 53.5527, departure_longitude: 10.0069, departure_timezone: "Europe/Berlin",
  arrival_latitude: 48.1405, arrival_longitude: 11.5583, arrival_timezone: "Europe/Berlin"
};
const NOTHING = { departureLocal: null, departurePlatform: null, arrivalLocal: null, arrivalPlatform: null };
const stop = (name, lat, lon, more = {}) => ({ name, lat, lon, tz: "Europe/Berlin", cancelled: false, ...more });

// Kiel - Hamburg - Würzburg - München: people get on and off in between.
function ride({ realTime = true, hamburg = {}, wuerzburg = {}, muenchen = {} } = {}) {
  return {
    realTime,
    from: stop("Kiel Hbf", 54.3147, 10.1319),
    intermediateStops: [
      stop("Hamburg-Harburg", 53.456, 9.992),
      stop("Hamburg Hbf", 53.5524, 10.0075, { arrival: "2027-02-17T07:55:00Z", departure: "2027-02-17T08:01:00Z", track: "14", ...hamburg }),
      stop("Würzburg Hbf", 49.8018, 9.9359, wuerzburg),
      stop("München Hbf", 48.1402, 11.5583, { arrival: "2027-02-17T13:41:00Z", departure: "2027-02-17T13:50:00Z", track: "19", ...muenchen })
    ],
    to: stop("Rosenheim", 47.8502, 12.1194)
  };
}

test("a late train has its live times and platforms at the User's own stations", () => {
  assert.deepEqual(readLive(ROW, [ride({ hamburg: { departure: "2027-02-17T08:03:00Z" }, muenchen: { arrival: "2027-02-17T13:48:00Z" } })]), {
    known: true, cancelled: false, departureLocal: "2027-02-17T09:03", departurePlatform: "14", arrivalLocal: "2027-02-17T14:48", arrivalPlatform: "19"
  });
});

test("without live data there are no live times, but the planned platform stays", () => {
  assert.deepEqual(readLive(ROW, [ride({ realTime: false, muenchen: { track: undefined } })]), { ...NOTHING, known: false, cancelled: false, departurePlatform: "14" });
});

test("a train cancelled without other live data is cancelled", () => {
  const cancelled = { cancelled: true };
  const live = readLive(ROW, [ride({ realTime: false, hamburg: cancelled, wuerzburg: cancelled, muenchen: cancelled })]);
  assert.deepEqual([live.known, live.cancelled], [true, true]);
});

for (const [where, expected] of [["hamburg", true], ["muenchen", true], ["wuerzburg", false]]) {
  test(`a train that does not stop in ${where} is ${expected ? "" : "not "}cancelled for this User`, () => {
    assert.equal(readLive(ROW, [ride({ [where]: { cancelled: true } })]).cancelled, expected);
  });
}

test("a train split at a border leaves with the first part and arrives with the last", () => {
  const first = { realTime: true, from: stop("Hamburg", 53.5527, 10.0069, { departure: "2027-02-17T08:05:00Z", track: "8" }), intermediateStops: [], to: stop("Border", 50, 10) };
  const last = { realTime: false, from: stop("Border", 50, 10), to: stop("München", 48.1405, 11.5583, { arrival: "2027-02-17T13:41:00Z", track: "3" }) };
  assert.deepEqual(readLive(ROW, [first, last]), { known: true, cancelled: false, departureLocal: "2027-02-17T09:05", departurePlatform: "8", arrivalLocal: null, arrivalPlatform: "3" });
});

test("a ride that does not call at both stations is another train", () => {
  const elsewhere = { realTime: true, from: stop("Köln", 50.943, 6.9587), intermediateStops: [], to: stop("München", 48.1405, 11.5583) };
  assert.equal(readLive(ROW, [elsewhere]), null);
  assert.equal(readLive(ROW, []), null);
});
