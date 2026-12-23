// From the answers of Transitous to the trains a User can pick.
import test from "node:test";
import assert from "node:assert/strict";
import { localToUtc, utcToLocal } from "../src/services/localTime.js";
import { distanceKm, toJourneys } from "../src/services/trainJourneys.js";
import { change, direct, duplicate, leg, noNumberTwice, split, walk } from "./transitousAnswers.js";

const one = (...legs) => toJourneys({ itineraries: [{ legs }] });

test("a direct train has what the form saves, with times on the stations' clocks", () => {
  assert.deepEqual(toJourneys(direct), [{
    minutes: 340,
    trains: [{
      trainNumber: "ICE 585", operator: "DB Fernverkehr AG",
      departureStationName: "Hamburg Hbf", departureCountry: null, departureLatitude: 53.552734, departureLongitude: 10.006908,
      departureTimezone: "Europe/Berlin", departureScheduledLocal: "2027-02-17T09:01",
      arrivalStationName: "München Hbf", arrivalCountry: null, arrivalLatitude: 48.1405, arrivalLongitude: 11.5583,
      arrivalTimezone: "Europe/Berlin", arrivalScheduledLocal: "2027-02-17T14:41",
      providerTripIds: "id-ICE 585-2027-02-17T08:01:00Z"
    }]
  }]);
});

test("a change keeps both trains", () => {
  assert.deepEqual(toJourneys(change)[0].trains.map((train) => train.trainNumber), ["ICE 175", "ICE 1507"]);
});

test("a train that two feeds split at the border is one train with both ids", () => {
  const [{ trains }] = toJourneys(split);
  assert.equal(trains.length, 1);
  assert.deepEqual([trains[0].trainNumber, trains[0].departureStationName, trains[0].arrivalStationName, trains[0].arrivalScheduledLocal],
    ["EC 17", "Zürich HB", "MILANO CENTRALE", "2027-02-17T12:51"]);
  assert.equal(trains[0].providerTripIds.split("\n").length, 2);
});

test("two trains of one line are not one train", () => {
  const ic2 = (number, ...route) => leg("IC2", ...route, { tripShortName: number });
  const [{ trains }] = one(
    ic2("865", "zuerich", "2027-02-17T08:05:00Z", "chiasso", "2027-02-17T10:20:00Z"),
    ic2("867", "chiasso", "2027-02-17T10:30:00Z", "milano", "2027-02-17T11:16:00Z")
  );
  assert.equal(trains.length, 2);
});

test("the same train again, long after or elsewhere, is another ride", () => {
  const first = leg("EC 17", "zuerich", "2027-02-17T08:33:00Z", "chiasso", "2027-02-17T10:55:00Z");
  assert.equal(one(first, leg("EC 17", "chiassoFs", "2027-02-17T11:56:00Z", "milano", "2027-02-17T12:50:00Z"))[0].trains.length, 2);
  assert.equal(one(first, leg("EC 17", "lyon", "2027-02-17T11:02:00Z", "milano", "2027-02-17T12:50:00Z"))[0].trains.length, 2);
});

test("two trains without a real number stay two trains", () => {
  assert.equal(toJourneys(noNumberTwice)[0].trains.length, 2);
});

test("a name without a number takes the number from the feed", () => {
  const named = (displayName, tripShortName) => one(leg(displayName, "paris", "2027-02-17T09:08:00Z", "lyon", "2027-02-17T11:10:00Z", { tripShortName }))[0].trains[0].trainNumber;
  assert.deepEqual([named("FR", "9281"), named("FR", ""), named("IC2", "865")], ["FR 9281", "FR", "IC2"]);
});

test("a journey that is listed twice is shown once, and a walk alone not at all", () => {
  assert.equal(toJourneys(duplicate).length, 1);
  assert.deepEqual(one(walk), []);
  assert.deepEqual(toJourneys({}), []);
});

test("09:00 in London is 09:00 UTC in winter and 08:00 in summer", () => {
  assert.equal(localToUtc("2027-02-17T09:00", "Europe/London"), "2027-02-17T09:00:00.000Z");
  assert.equal(localToUtc("2027-07-17T09:00", "Europe/London"), "2027-07-17T08:00:00.000Z");
  assert.equal(utcToLocal("2027-07-17T22:30:00Z", "Europe/London"), "2027-07-17T23:30");
  assert.equal(utcToLocal("2027-07-17T22:30:00Z", "Europe/Paris"), "2027-07-18T00:30");
});

test("Paris Nord and Gare de Lyon are 4 km apart", () => {
  const km = distanceKm({ latitude: 48.8809, longitude: 2.3553 }, { latitude: 48.8449, longitude: 2.3735 });
  assert.ok(km > 4 && km < 4.5, String(km));
});
