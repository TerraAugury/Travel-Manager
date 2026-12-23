// The Trips screen: the Trip's heading and menu, its rows, and what deleting asks.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { answerNo, answerYes, el, pressCard, question, questionTitle, questionYes, server, settle } from "./fakeApp.js";
import { net, openApp, release, signedInDevice } from "./fakeDevice.js";

const HOTEL = { id: "h1", hotel_name: "Alpina", check_in_date: "2999-02-01", check_out_date: "2999-02-02", pax_count: 1, payment_type: "pay_at_hotel", confirmation_id: "HTL-1" };
const hidden = (id) => el(id).classList.contains("hidden");
const text = (id) => el(id).innerHTML.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(async () => { await signedInDevice(); server.trips[0].hotels = [{ ...HOTEL }]; await openApp(); server.requests = []; });

test("the heading is the Trip, with its dates and what is in it", async () => {
  assert.equal(el("trip-title").textContent, "Trip");
  assert.match(el("trip-dates").textContent, /^1\D+10 Feb 2999$/);
  assert.equal(el("trip-events-summary").textContent, "1 flight, 1 hotel");
  assert.equal(hidden("trip-form"), true);
});

test("without any Trip, the screen offers to create the first one", async () => {
  server.trips = [];
  await openApp();
  assert.equal(el("trip-title").textContent, "No trips yet");
  assert.equal(hidden("trip-form"), false);
  assert.equal(hidden("trip-add"), true);
});

test("New trip shows the form, and creating the Trip hides it again", async () => {
  el("new-trip-btn").dispatch("click");
  assert.equal(hidden("trip-form"), false);
  el("trip-name").value = "Rome";
  el("trip-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["POST /trips"]);
  assert.equal(hidden("trip-form"), true);
});

test("only the Owner sees Share, Rename and Delete", async () => {
  const actions = ["trip-share-btn", "trip-rename-btn", "trip-delete-btn"];
  assert.deepEqual(actions.map(hidden), [false, false, false]);
  server.trips[0].is_shared = 1;
  await openApp();
  assert.deepEqual(actions.map(hidden), [true, true, true]);
});

test("a hotel row shows the stay, and offers to copy only a number it has", async () => {
  assert.match(text("trip-events-list"), /Alpina 1 Feb to 2 Feb, 1 night 1 guest, pay at hotel/);
  assert.match(el("trip-events-list").innerHTML, /data-copy="HTL-1"/);
  server.trips[0].hotels[0].confirmation_id = "";
  await openApp();
  assert.doesNotMatch(el("trip-events-list").innerHTML, /data-copy/);
});

for (const [kind, id, title] of [["flight", "next", "Delete flight LH1?"], ["hotel", "h1", "Delete hotel Alpina?"]]) {
  test(`deleting a ${kind} names it, and does nothing unless the User agrees`, async () => {
    pressCard(kind === "flight" ? "del-flight" : "del-hotel", id);
    await settle();
    assert.equal(questionTitle(), title);
    assert.equal(questionYes(), `Delete ${kind}`);
    await answerNo();
    assert.deepEqual(server.requests, []);
    pressCard(kind === "flight" ? "del-flight" : "del-hotel", id);
    await settle();
    await answerYes();
    assert.deepEqual(server.requests, [`DELETE /trips/t1/${kind}s/${id}`]);
  });
}

test("deleting a Trip names it and what goes with it", async () => {
  el("trip-delete-btn").dispatch("click");
  await settle();
  assert.equal(questionTitle(), "Delete trip Trip?");
  assert.equal(questionYes(), "Delete trip");
  await answerNo();
  assert.deepEqual(server.requests, []);
});

test("choosing another Trip shows its name at once, and never the old Trip's rows under it", async () => {
  server.trips.push({ id: "t2", name: "Spain", start_date: "2999-03-01", end_date: "2999-03-02", flights: [] });
  await openApp();
  net.hold = "/trips/t2/flights";
  el("trip-select").value = "t2";
  el("trip-select").dispatch("change");
  await settle();
  assert.equal(el("trip-title").textContent, "Spain");
  assert.match(text("trip-events-list"), /Loading/);
  assert.doesNotMatch(text("trip-events-list"), /LH1|Alpina/);
  el("trip-delete-btn").dispatch("click");
  await settle();
  assert.match(question(), /^Its flights, trains and hotels are deleted too/);
  await answerNo();
  await release();
  assert.match(text("trip-events-list"), /No flights, trains or hotels yet/);
});

test("a flight under two PNRs counts once, and deleting from its pass deletes only that booking", async () => {
  const [mine] = server.trips[0].flights;
  server.trips[0].flights = [mine, { ...mine, id: "second", pnr: "OTHER", passenger_names: ["Clara"] }];
  await openApp();
  server.requests = [];
  assert.equal(el("trip-events-summary").textContent, "1 flight, 1 hotel");
  assert.equal(el("trip-events-list").innerHTML.match(/data-row="flight/g).length, 1);
  pressCard("del-flight", "second");
  await settle();
  assert.match(question(), /for Clara\./);
  await answerYes();
  assert.deepEqual(server.requests, ["DELETE /trips/t1/flights/second"]);
});
