// A new flight, train or hotel starts on the first day of its Trip, so that nobody pages through months.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, pressCard, server, settle } from "./fakeApp.js";
import { openApp, signedInDevice } from "./fakeDevice.js";
import { trainRow } from "./trains.js";

const flight = (day) => ({ id: `f${day}`, flight_number: "LH1", passenger_names: [], created_at: "2026-01-01 08:00:00", departure_airport_code: "FRA", arrival_airport_code: "PMI", departure_scheduled_local: `${day}T10:00` });
const hotel = (from, to) => ({ id: "h1", hotel_name: "Alpina", check_in_date: from, check_out_date: to, pax_count: 1, payment_type: "prepaid", passenger_names: [] });
const open = async (trip) => { for (const id of ["flight-dep-time", "flight-arr-time", "train-arrival", "hotel-checkin"]) el(id).listeners = {}; Object.assign(server.trips[0], { flights: [], hotels: [], start_date: null, end_date: null }, trip); await openApp(); };
// A real browser empties the fields on reset().
const add = (kind) => {
  for (const id of ["hotel-checkin", "hotel-checkout", "train-date", "train-arrival"]) el(id).value = "";
  el(`add-${kind}-btn`).dispatch("click");
};
const type = (id, value) => { el(id).value = value; el(id).dispatch("input"); el(id).dispatch("change"); };

beforeEach(signedInDevice);

test("every form starts on the first day of what is in the Trip", async () => {
  await open({ flights: [flight("2999-06-12"), flight("2999-06-20")], hotels: [hotel("2999-06-10", "2999-06-12")], start_date: "2999-01-01" });
  add("flight");
  assert.equal(el("flight-lookup-date").value, "2999-06-10");
  add("train");
  assert.equal(el("train-date").value, "2999-06-10");
  add("hotel");
  assert.deepEqual([el("hotel-checkin").value, el("hotel-checkout").value, el("hotel-checkout").min], ["2999-06-10", "2999-06-11", "2999-06-10"]);
});

test("a train counts as well, an empty Trip offers its own dates, and without any the fields stay empty", async () => {
  await open({ trains: [trainRow("ICE 1", ["A", "2999-05-31T09:00"], ["B", "2999-05-31T12:00"])], flights: [flight("2999-06-12")] });
  add("flight");
  assert.equal(el("flight-lookup-date").value, "2999-05-31");
  await open({ trains: [], start_date: "2999-07-01" });
  add("flight");
  assert.equal(el("flight-lookup-date").value, "2999-07-01");
  await open({ trains: [] });
  add("hotel");
  assert.deepEqual([el("hotel-checkin").value, el("hotel-checkout").value], ["", ""]);
});

test("the check-out is the day after the check-in, unless a later one was chosen", async () => {
  await open({});
  add("hotel");
  type("hotel-checkin", "2999-02-28");
  assert.equal(el("hotel-checkout").value, "2999-03-01");
  type("hotel-checkout", "2999-03-05");
  type("hotel-checkin", "2999-03-02");
  assert.equal(el("hotel-checkout").value, "2999-03-05");
  type("hotel-checkin", "2999-03-05");
  assert.equal(el("hotel-checkout").value, "2999-03-06");
});

test("editing keeps the saved dates", async () => {
  await open({ flights: [flight("2999-06-12")], hotels: [hotel("2999-06-20", "2999-06-22")] });
  pressCard("edit-hotel", "h1");
  assert.deepEqual([el("hotel-checkin").value, el("hotel-checkout").value], ["2999-06-20", "2999-06-22"]);
});

test("a time is offered on the right day, and is gone again when nobody chose it", async () => {
  await open({ flights: [flight("2999-06-12")] });
  add("flight");
  el("flight-dep-time").dispatch("focus");
  assert.equal(el("flight-dep-time").value, "2999-06-12T12:00");
  el("flight-dep-time").dispatch("blur");
  assert.equal(el("flight-dep-time").value, "");
  el("flight-dep-time").dispatch("focus");
  type("flight-dep-time", "2999-06-13T09:15");
  el("flight-dep-time").dispatch("blur");
  assert.equal(el("flight-dep-time").value, "2999-06-13T09:15");
  el("flight-arr-time").dispatch("focus");
  assert.equal(el("flight-arr-time").value, "2999-06-13T09:15");
  el("flight-arr-time").value = "2999-06-13T11:00"; // a Lookup answers meanwhile
  el("flight-arr-time").dispatch("blur");
  assert.equal(el("flight-arr-time").value, "2999-06-13T11:00");
  await settle(0);
});

test("the check-out follows the check-in in both directions, until someone chooses one", async () => {
  await open({ flights: [flight("2999-06-28")] });
  add("hotel");
  assert.equal(el("hotel-checkout").value, "2999-06-29");
  for (const [checkin, checkout] of [["2999-06-12", "2999-06-13"], ["2999-07-10", "2999-07-11"], ["2999-07-05", "2999-07-06"]]) {
    type("hotel-checkin", checkin);
    assert.equal(el("hotel-checkout").value, checkout);
  }
});

test("a saved check-out is a chosen one", async () => {
  await open({ hotels: [hotel("2999-06-12", "2999-06-13")] });
  add("hotel");
  pressCard("edit-hotel", "h1");
  type("hotel-checkin", "2999-06-10");
  assert.equal(el("hotel-checkout").value, "2999-06-13");
});

test("saving with a time that is only offered leaves the field empty, and refusing it offers nothing", async () => {
  await open({ flights: [flight("2999-06-12")] });
  add("flight");
  el("flight-dep-time").dispatch("focus");
  el("flight-form").setAttribute("type=submit", "1"); // for the fake closest()
  el("flight-form").dispatch("click"); // Save, or Enter, which presses it
  assert.equal(el("flight-dep-time").value, "");
  el("flight-dep-time").dispatch("invalid");
  el("flight-dep-time").dispatch("focus"); // the browser does this by itself
  assert.equal(el("flight-dep-time").value, "");
  await settle(5);
  el("flight-dep-time").dispatch("focus");
  assert.equal(el("flight-dep-time").value, "2999-06-12T12:00");
});

test("the entries of the Trip shown before do not count", async () => {
  await open({ flights: [{ ...flight("2999-06-12"), trip_id: "other" }], start_date: "2999-08-01" });
  add("flight");
  assert.equal(el("flight-lookup-date").value, "2999-08-01");
});
