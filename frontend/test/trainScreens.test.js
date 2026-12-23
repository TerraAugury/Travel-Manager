// Trains on Trips and Upcoming, in the real app on a fake page.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { answerYes, el, pressCard, pressUpcoming, question, questionTitle, server, settle } from "./fakeApp.js";
import { net, openApp, signedInDevice, signOut } from "./fakeDevice.js";
import { trainRow } from "./trains.js";
import { renderAllTripsDetails } from "../src/insightsModules/tripStats.js";
import { getState } from "../src/state.js";
import { trainRecord } from "./trains.js";

const ICE = trainRow("ICE 585", ["Hamburg Hbf", "2999-02-01T12:00"], ["München Hbf", "2999-02-01T17:40"], ["Tilda"], { id: "ice" });
const EC = trainRow("EC 17", ["Zürich HB", "2999-02-03T09:33"], ["Milano Centrale", "2999-02-03T12:51"], ["Alice"], { id: "ec" });
const HOTEL = { id: "h1", hotel_name: "Alpina", check_in_date: "2999-02-02", check_out_date: "2999-02-03", pax_count: 1, payment_type: "prepaid" };
const text = (id) => el(id).innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const order = (html, ...parts) => parts.map((part) => html.indexOf(part)).every((at, i, all) => at >= 0 && (!i || at > all[i - 1]));

beforeEach(async () => {
  await signedInDevice();
  Object.assign(server.trips[0], { hotels: [HOTEL], trains: [ICE, EC] });
  await openApp();
  server.requests = [];
});

test("Trips lists trains by day, between flights and hotels, and counts them", () => {
  assert.ok(order(text("trip-events-list"), "LH1", "ICE 585", "Alpina", "EC 17"), text("trip-events-list"));
  assert.equal(el("trip-events-summary").textContent, "1 flight, 2 trains, 1 hotel");
});

test("deleting a train asks first, on Trips and on Upcoming", async () => {
  pressCard("del-train", "ice");
  await settle();
  assert.equal(questionTitle(), "Delete train ICE 585?");
  assert.match(question(), /^Hamburg Hbf to München Hbf/);
  await answerYes();
  assert.deepEqual(server.requests, ["DELETE /trips/t1/trains/ice"]);
  pressUpcoming("del", "ec", "train");
  await settle();
  assert.match(question(), /in the trip Trip/);
  await answerYes();
  assert.deepEqual(server.requests.slice(1), ["DELETE /trips/t1/trains/ec"]);
  assert.doesNotMatch(text("trip-events-list"), /ICE 585|EC 17/);
});

test("the question before a Trip is deleted counts its trains", async () => {
  el("trip-delete-btn").dispatch("click");
  await settle();
  assert.equal(question(), "Its 1 flight, 2 trains and 1 hotel are deleted too. You cannot undo this.");
});

test("without a connection the trains are still there, and nothing can be added", async () => {
  net.mode = "down";
  await openApp();
  assert.match(text("trip-events-list"), /ICE 585/);
  assert.match(text("upcoming-list"), /EC 17/);
  assert.equal(el("add-train-btn").disabled, true);
});

test("signing out leaves no trains behind", async () => {
  await signOut();
  assert.deepEqual(getState().trains, []);
  assert.doesNotMatch(text("upcoming-list"), /ICE 585/);
});

test("the statistics count trains, and one train under two references once", () => {
  const element = () => ({ innerHTML: "", classList: { add() {}, remove() {} } });
  const [stats, people] = [element(), element()];
  const twice = [{ ...ICE, id: "a", booking_reference: "R1" }, { ...ICE, id: "b", booking_reference: "R2", arrival_scheduled_local: null }, EC].map(trainRecord);
  renderAllTripsDetails([{ id: "t1", records: [], hotels: [], trains: twice }], stats, people, element());
  assert.match(stats.innerHTML, /1 trip, 0 flights, 2 trains, 0 hotel nights/);
  assert.match(people.innerHTML, /Alice<.*1 trip, 0 flights, 1 train<.*Tilda<.*1 trip, 0 flights, 1 train</);
});
