import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, pressCard, server, settle } from "./fakeApp.js";
import { net, openApp, release, signedInDevice } from "./fakeDevice.js";
import "./fakePassengers.js";

const HOTEL = { id: "h1", hotel_name: "Alpina", check_in_date: "2999-02-01", check_out_date: "2999-02-05", pax_count: 2, payment_type: "prepaid", passenger_names: [] };
const status = () => el("flight-lookup-status").textContent;
const press = async (id) => { el(id).dispatch("click"); await settle(); };

beforeEach(async () => {
  await signedInDevice();
  server.trips[0].hotels = [{ ...HOTEL }];
  await openApp();
  el("add-flight-btn").dispatch("click");
  for (const id of ["number", "lookup-date", "dep-name", "dep-code", "arr-name", "arr-code", "dep-time"]) el(`flight-${id}`).value = "";
});

test("the dialogs say what they do", () => {
  assert.equal(el("flight-overlay-title").textContent, "Add flight");
  pressCard("edit-flight", "next");
  assert.equal(el("flight-overlay-title").textContent, "Edit flight");
  el("add-hotel-btn").dispatch("click");
  assert.equal(el("hotel-overlay-title").textContent, "Add hotel");
});

test("Lookup says what it still needs", async () => {
  await press("flight-lookup-btn");
  assert.match(status(), /Enter the flight number/);
  el("flight-number").value = "LH1";
  await press("flight-lookup-btn");
  assert.match(status(), /Choose the travel date/);
});

test("Lookup says that it is working", async () => {
  el("flight-number").value = "LH1";
  el("flight-lookup-date").value = "2999-02-01";
  net.hold = "/flights/lookup?fn=LH1&provider=aerodatabox&date=2999-02-01";
  await press("flight-lookup-btn");
  assert.match(status(), /Looking up LH1/);
  assert.equal(el("flight-lookup-btn").disabled, true);
  await release();
  assert.equal(el("flight-lookup-btn").disabled, false);
  assert.doesNotMatch(status(), /Looking up/);
});

test("a flight that cannot be saved names the empty fields, and the message is scrolled into view", async () => {
  let scrolls = 0;
  el("flight-lookup-status").scrollIntoView = () => { scrolls += 1; };
  el("flight-number").value = "LH1";
  el("flight-lookup-date").value = "2999-02-01";
  Object.assign(net, { fail: "/flights/lookup?fn=LH1&provider=aerodatabox&date=2999-02-01", failWith: [502, "The provider is down."] });
  await press("flight-lookup-btn");
  assert.match(status(), /provider is down/);
  Object.assign(el("flight-dep-name"), { value: "Hamburg" });
  scrolls = 0;
  server.requests = [];
  el("flight-form").dispatch("submit");
  await settle();
  assert.match(status(), /From: code, To: airport, To: code, Departure/);
  assert.equal(scrolls, 1);
  assert.deepEqual(server.requests, []);
});

test("a hotel's check-out cannot be before its check-in", () => {
  pressCard("edit-hotel", "h1");
  assert.equal(el("hotel-checkout").min, "2999-02-01");
  el("hotel-checkin").value = "2999-02-03";
  el("hotel-checkin").dispatch("input");
  assert.equal(el("hotel-checkout").min, "2999-02-03");
  el("add-hotel-btn").dispatch("click");
  assert.equal(el("hotel-checkout").min, "2999-02-01"); // of the new hotel, not of the one edited before
});
