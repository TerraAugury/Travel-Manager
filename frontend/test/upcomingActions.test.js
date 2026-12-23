import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerYes, el, pressUpcoming, question, questionTitle, server, setPastTripsSwitch, settle, typeDeparture } from "./fakeApp.js";

const { bootstrap } = await import("../src/bootstrap.js");
const { getState, setSelectedTripId, setShowPastTrips } = await import("../src/state.js");

function row(id, day, extra = {}) {
  return {
    id, flight_number: id.toUpperCase(), passenger_names: ["Alice"], created_at: "2999-01-01 08:00:00",
    departure_airport_code: "FRA", arrival_airport_code: "LHR",
    departure_scheduled: day && `${day}T08:00:00.000Z`, departure_scheduled_local: day && `${day}T08:00`, ...extra
  };
}
const formIsOpen = () => el("flight-overlay").getAttribute("aria-hidden") === "false";
const listed = (id) => el("upcoming-list").innerHTML.includes(`data-del-flight="${id}"`);

// "undated" was saved without a departure time, so Upcoming lists it although its Trip is past.
beforeEach(async () => {
  Object.assign(server, {
    requests: [], slowTrip: "",
    trips: [
      { id: "past", name: "Past", start_date: "1999-01-01", end_date: "1999-01-10", flights: [row("old", "1999-01-01"), row("undated", null)] },
      { id: "future", name: "Future", start_date: "2999-02-01", end_date: "2999-02-10", flights: [row("next", "2999-02-01")] },
      { id: "later", name: "Later", start_date: "2999-03-01", end_date: "2999-03-10", flights: [row("last", "2999-03-01")] }
    ]
  });
  alerts.length = 0;
  for (const id of ["show-past-trips", "flight-form"]) el(id).listeners = {}; // bootstrap() binds them again
  el("flight-overlay").setAttribute("aria-hidden", "true");
  setShowPastTrips(false);
  setSelectedTripId(null);
  await bootstrap();
  await settle();
  server.requests = [];
  assert.equal(getState().selectedTripId, "future");
});

test("the past trips switch redraws Upcoming at once, both ways", async () => {
  assert.equal(listed("old"), false);
  setPastTripsSwitch(true);
  assert.equal(listed("old"), true);
  await settle();
  setPastTripsSwitch(false);
  assert.equal(listed("old"), false);
  await settle();
  assert.equal(listed("old"), false);
});

test("Delete in Upcoming asks first, then sends the flight's own Trip, even a hidden past one", async () => {
  pressUpcoming("del", "undated");
  await settle();
  assert.equal(questionTitle(), "Delete flight UNDATED?");
  assert.match(question(), /FRA to LHR/);
  assert.deepEqual(server.requests, []);
  await answerYes();
  assert.deepEqual(server.requests, ["DELETE /trips/past/flights/undated"]);
  assert.equal(listed("undated"), false);
  assert.equal(getState().selectedTripId, "future");
});

test("Edit in Upcoming on a hidden past Trip shows past trips, fills the form and saves to that Trip", async () => {
  pressUpcoming("edit", "undated");
  await settle();
  assert.equal(formIsOpen(), true);
  assert.equal(el("flight-number").value, "UNDATED");
  assert.equal(getState().selectedTripId, "past");
  assert.equal(el("show-past-trips").checked, true);
  assert.equal(listed("old"), true);
  typeDeparture(); // this flight was saved without one
  el("flight-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["PATCH /trips/past/flights/undated"]);
  assert.equal(getState().selectedTripId, "past");
});

test("Edit on a flight that no longer exists says so and opens no form", async () => {
  server.trips[2].flights = [];
  pressUpcoming("edit", "last");
  await settle();
  assert.equal(formIsOpen(), false);
  assert.equal(alerts.length, 1);
});

test("Edit pressed on two flights opens only the last one, on its own Trip", async () => {
  server.slowTrip = "later";
  pressUpcoming("edit", "last");
  pressUpcoming("edit", "next");
  await settle(100);
  assert.equal(getState().selectedTripId, "future");
  assert.equal(formIsOpen(), true);
  assert.equal(el("flight-number").value, "NEXT");
  assert.deepEqual(alerts, []);
});

test("Upcoming names the Trip of each flight", () => {
  assert.match(el("upcoming-list").innerHTML, /row-trip">Future<.*row-trip">Later</s);
});
