// Forms used while an earlier request of theirs is still unanswered.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, el, pressUpcoming, server, settle, typeDeparture } from "./fakeApp.js";
import { net, openApp, release, signedInDevice } from "./fakeDevice.js";

const { setSelectedTripId } = await import("../src/state.js");

const flight = (id, day) => ({
  id, flight_number: id.toUpperCase(), passenger_names: ["Alice"], created_at: "2026-01-01 08:00:00", departure_airport_code: "FRA",
  arrival_airport_code: "LHR", departure_scheduled: `${day}T08:00:00.000Z`, departure_scheduled_local: `${day}T08:00`
});

beforeEach(async () => { alerts.length = 0; await signedInDevice(); server.requests = []; });

test("an edit made while another save is running is kept and saved", async () => {
  server.trips[0].flights.push(flight("two", "2999-02-02"));
  await openApp();
  server.requests = [];
  el("add-flight-btn").dispatch("click");
  net.hold = "/trips/t1/flights";
  typeDeparture();
  el("flight-form").dispatch("submit");
  await settle();
  net.hold = "";
  pressUpcoming("edit", "two");
  await settle();
  await release(); // the first save is answered while the second form is open
  assert.equal(el("flight-overlay").classList.contains("hidden"), false);
  el("flight-form").dispatch("submit");
  await settle(60);
  assert.deepEqual(server.requests, ["POST /trips/t1/flights", "PATCH /trips/t1/flights/two"]);
});

test("a second flight added while the first is being saved is saved too", async () => {
  net.hold = "/trips/t1/flights";
  for (let i = 0; i < 2; i += 1) {
    el("add-flight-btn").dispatch("click");
    typeDeparture();
    el("flight-form").dispatch("submit");
    await settle();
  }
  await release();
  assert.equal(server.requests.length, 2);
});

test("a late lookup does not fill the form of another flight", async () => {
  net.hold = "/flights/lookup?fn=LH1&provider=aerodatabox&date=2999-02-01";
  el("add-flight-btn").dispatch("click");
  el("flight-number").value = "LH1";
  el("flight-lookup-date").value = "2999-02-01";
  el("flight-lookup-btn").dispatch("click");
  await settle();
  pressUpcoming("edit", "next");
  await settle();
  const before = el("flight-dep-code").value;
  await release();
  assert.equal(before, "FRA");
  assert.equal(el("flight-dep-code").value, "FRA");
});

test("Add Hotel opens an empty form", async () => {
  let resets = 0;
  el("hotel-form").reset = () => { resets += 1; };
  el("add-hotel-btn").dispatch("click");
  assert.equal(resets, 1);
});

for (const [kind, fill] of [["flight", () => typeDeparture()], ["hotel", () => { el("hotel-name").value = "Hilton"; }]]) {
  test(`a new ${kind} goes to the Trip its form was opened in, also when the lists then select another`, async () => {
    server.trips = [
      { id: "rome", name: "Rome", start_date: "2999-01-01", end_date: "2999-01-02", flights: [] },
      { id: "paris", name: "Paris", start_date: "2999-05-01", end_date: "2999-05-05", flights: [] }
    ];
    await openApp();
    el("trip-select").value = "rome";
    el("trip-select").dispatch("change");
    await settle();
    server.requests = [];
    el(`add-${kind}-btn`).dispatch("click");
    setSelectedTripId("paris"); // as a refresh does when Rome is over and past Trips are hidden
    fill();
    el(`${kind}-form`).dispatch("submit");
    await settle(60);
    assert.deepEqual(server.requests, [`POST /trips/rome/${kind}s`]);
  });
}
