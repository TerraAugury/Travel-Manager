// Edit flight, Lookup, Save. The server skips what `seen` says was not changed, so `seen` must stay the saved flight.
import test from "node:test";
import assert from "node:assert/strict";
import { el, pressCard, server, settle, typeDeparture } from "./fakeApp.js";
import { openApp, signedInDevice } from "./fakeDevice.js";
import { save, shown, tap } from "./fakePassengers.js";

const { setPeople } = await import("../src/people.js");
const { syncPassengerPickers } = await import("../src/passengerPicker.js");
const flight = (id, name) => ({
  id, flight_number: "LH900", passenger_names: [name], created_at: "2026-01-01 08:00:00", departure_airport_code: "FRA",
  arrival_airport_code: "LHR", departure_scheduled: "2999-03-02T10:00:00.000Z", departure_scheduled_local: "2999-03-02T10:00",
  departure_timezone: "Europe/Berlin", arrival_scheduled_local: "2999-03-02T23:30", arrival_timezone: "Europe/London"
});

test("what a lookup changes in a saved flight is saved", async () => {
  await signedInDevice();
  Object.assign(server.trips[0], { flights: [flight("one", "Ann")] });
  await openApp();
  pressCard("edit-flight", "one");
  const send = globalThis.fetch;
  globalThis.fetch = async (url, options) => (url.includes("/flights/lookup?")
    ? { ok: true, status: 200, text: async () => JSON.stringify({ flight_number: "LH902", departure_airport_code: "FRA", arrival_airport_code: "LHR", departure_scheduled_local: "2999-03-02T13:00" }) }
    : send(url, options));
  el("flight-lookup-btn").dispatch("click");
  await settle();
  globalThis.fetch = send;
  const body = await save("flight");
  assert.deepEqual([body.flightNumber, body.departureScheduledLocal], ["LH902", "2999-03-02T13:00"]);
  assert.deepEqual([body.departureTimezone, body.arrivalTimezone], ["Europe/Berlin", "Europe/London"]); // the lookup knew none
  assert.deepEqual([body.seen.flightNumber, body.seen.departureScheduledLocal], ["LH900", "2999-03-02T10:00"]);
});

test("a lookup saves the timezone of a flight that had none, also after a flight from the same airport", async () => {
  await signedInDevice();
  Object.assign(server.trips[0], { flights: [flight("one", "Ann"), { ...flight("two", "Ben"), departure_timezone: null, arrival_timezone: null }] });
  await openApp();
  pressCard("edit-flight", "one");
  pressCard("edit-flight", "two");
  const send = globalThis.fetch;
  globalThis.fetch = async (url, options) => (url.includes("/flights/lookup?")
    ? { ok: true, status: 200, text: async () => JSON.stringify({ ...flight("", "Ben"), id: undefined }) }
    : send(url, options));
  el("flight-lookup-btn").dispatch("click");
  await settle();
  globalThis.fetch = send;
  const body = await save("flight");
  assert.deepEqual([body.seen.departureTimezone, body.departureTimezone], [null, "Europe/Berlin"]);
});

test("another travel date moves the times of a saved flight, and a new flight knows nothing of it", async () => {
  await signedInDevice();
  Object.assign(server.trips[0], { flights: [flight("one", "Ann")] });
  await openApp();
  pressCard("edit-flight", "one");
  el("flight-lookup-date").value = "2999-04-01";
  el("flight-lookup-date").dispatch("change");
  const moved = await save("flight");
  assert.deepEqual([moved.departureScheduledLocal, moved.arrivalScheduledLocal], ["2999-04-01T10:00", "2999-04-01T23:30"]);
  pressCard("edit-flight", "one");
  el("add-flight-btn").dispatch("click");
  typeDeparture();
  assert.equal("seen" in (await save("flight")), false);
});

test("names keep their places while the form is open", async () => {
  await signedInDevice();
  Object.assign(server.trips[0], { flights: [flight("one", "Ann"), flight("two", "Ben")] });
  await openApp();
  el("add-flight-btn").dispatch("click");
  tap("flight", "Ann");
  const record = (id, ...paxNames) => ({ id, paxNames });
  setPeople([{ records: [record("1", "Ann"), record("2", "Ben"), record("3", "Ben")] }]); // the last save arrives
  syncPassengerPickers();
  assert.deepEqual(Object.entries(shown("flight")), [["Ann", true], ["Ben", false]]);
});
