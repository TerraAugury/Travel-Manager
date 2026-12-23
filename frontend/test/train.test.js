import test from "node:test";
import assert from "node:assert/strict";
import { legsFromTrips } from "../src/legs.js";
import { peopleNames, setPeople } from "../src/people.js";
import { countLegs } from "../src/rows.js";
import { toTrain } from "../src/train.js";
import { trainRecord, trainRow } from "./trains.js";

const LIVE = { known: true, cancelled: false, departureLocal: "2026-06-18T09:06" };
const ICE = trainRow("ICE 585", ["Hamburg Hbf", "2026-06-18T09:01"], ["München Hbf", "2026-06-18T14:41"], ["Anna"], { booking_reference: "R1", provider_trip_ids: "a", live_json: JSON.stringify(LIVE), live_at: 5 });

test("a train has the shape of a flight, from the API and from the export", () => {
  const train = toTrain(ICE, "t1");
  assert.deepEqual(train, toTrain(trainRecord(ICE), "t1"));
  assert.deepEqual(train, {
    kind: "train", id: ICE.id, tripId: "t1", flightNumber: "ICE 585", airline: "DB", pnr: "R1", passengers: ["Anna"],
    departureCode: "", departureName: "Hamburg Hbf", departureCountry: "DE", departureLatitude: 53.5527, departureLongitude: 10.0069,
    departureLocal: "2026-06-18T09:01", departureTime: "09:01", departureInstant: Date.parse("2026-06-18T07:01Z"), departureExact: true,
    arrivalCode: "", arrivalName: "München Hbf", arrivalCountry: "DE", arrivalLatitude: 48.1405, arrivalLongitude: 11.5583,
    arrivalLocal: "2026-06-18T14:41", arrivalTime: "14:41", arrivalDay: "2026-06-18", arrivalInstant: Date.parse("2026-06-18T12:41Z"), arrivalExact: true,
    day: "2026-06-18", listDay: "2026-06-18", providerTripIds: "a", live: LIVE, liveAt: 5
  });
});

test("without a timezone the time is not exact, and without an arrival time there is none", () => {
  const train = toTrain(trainRow("TER 1", ["Somewhere", "2026-06-18T09:01"], ["München Hbf"]));
  assert.deepEqual([train.departureExact, train.departureTime, train.arrivalExact, train.arrivalTime, train.arrivalDay, train.departureLatitude], [false, "09:01", false, "", "", null]);
});

test("the legs of all Trips are flights and trains in the order they leave", () => {
  const flight = { id: "f", paxNames: ["Ben"], route: { flightNumber: "LH1", departure: { iata: "HAM", scheduledLocal: "2026-06-18T07:00" }, arrival: { iata: "FRA" } } };
  const trips = [{ id: "t1", trains: [trainRecord(ICE)] }, { id: "t2", records: [flight] }, { id: "old" }];
  assert.deepEqual(legsFromTrips(trips).map(({ kind, tripId }) => [kind, tripId]), [["flight", "t2"], ["train", "t1"]]);
  assert.deepEqual(legsFromTrips(trips, "Anna").map(({ kind }) => kind), ["train"]);
  assert.deepEqual(legsFromTrips(null), []);
});

test("counts name only what there is", () => {
  const [flight, train] = [{ kind: "flight" }, { kind: "train" }];
  assert.deepEqual([[flight, flight, train], [train, train], [flight], []].map(countLegs), ["2 flights, 1 train", "2 trains", "1 flight", ""]);
});

test("someone who only takes trains is known by name and colour", () => {
  setPeople([{ id: "t1", records: [], hotels: [], trains: [trainRecord(ICE)] }]);
  assert.deepEqual(peopleNames(), ["Anna"]);
  setPeople([]);
});
