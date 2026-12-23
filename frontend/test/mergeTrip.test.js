// Merging two Trips from the menu of the Trips screen.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerNo, answerYes, el, question, questionTitle, server, settle } from "./fakeApp.js";
import { net, openApp, signedInDevice } from "./fakeDevice.js";

const { getState } = await import("../src/state.js");
const { peopleGainingAccess } = await import("../src/mergeTrip.js");
const hidden = (id) => el(id).classList.contains("hidden");
const share = (who, trip_id) => ({ id: `${who}-${trip_id}`, shared_with_user_id: who, shared_with_display_name: who, trip_id });

beforeEach(async () => {
  alerts.length = 0;
  await signedInDevice();
  server.shares = [];
  server.trips.push(
    { id: "t2", name: "Rome <3", start_date: "2999-03-01", end_date: "2999-03-02", flights: [{ ...server.trips[0].flights[0], id: "rome", flight_number: "AZ9" }] },
    { id: "theirs", name: "Theirs", is_shared: 1, flights: [] }
  );
  await openApp();
  server.requests = [];
});

async function askToMerge() {
  el("trip-merge-btn").dispatch("click");
  el("merge-source").value = "t2";
  el("merge-form").dispatch("submit");
  await settle();
}

test("the dialog offers the User's other Trips, with their names escaped", () => {
  el("trip-merge-btn").dispatch("click");
  assert.equal(el("merge-overlay").getAttribute("aria-hidden"), "false");
  assert.equal(el("merge-source").innerHTML, '<option value="t2">Rome &lt;3 (03/2999)</option>');
});

test("merging asks first, and then shows the merged Trip", async () => {
  await askToMerge();
  assert.equal(questionTitle(), "Merge Rome <3 (03/2999) into Trip (02/2999)?");
  assert.doesNotMatch(question(), /able to edit/);
  await answerNo();
  assert.deepEqual(server.requests, []);
  assert.equal(el("merge-overlay").getAttribute("aria-hidden"), "false");
  await askToMerge();
  await answerYes();
  assert.deepEqual(server.requests, ["POST /trips/t1/merge"]);
  assert.equal(el("merge-overlay").getAttribute("aria-hidden"), "true");
  assert.equal(getState().selectedTripId, "t1");
  assert.match(el("trip-events-list").innerHTML, /AZ9/);
  assert.deepEqual(alerts, []);
});

test("the question names who gains access", async () => {
  server.shares = [share("Anna", "t2")];
  await askToMerge();
  assert.match(question(), /able to edit everything in the merged trip: Anna\./);
  await answerNo();
});

test("if the shares cannot be loaded, nothing is merged", async () => {
  net.fail = "/trips/shares";
  await askToMerge();
  assert.equal(question(), "");
  assert.deepEqual(server.requests, []);
  assert.equal(alerts.length, 1);
});

test("only people who can edit just one of the Trips gain access", () => {
  const shares = [share("Both", "a"), share("Both", "b"), share("All", null), share("All", "a"), share("OnlyA", "a"), share("OnlyB", "b"), share("Other", "c")];
  assert.deepEqual(peopleGainingAccess(shares, ["a", "b"]), ["OnlyA", "OnlyB"]);
});

test("Merge is offered only on an own Trip, with another own Trip to merge", async () => {
  assert.equal(hidden("trip-merge-btn"), false);
  server.trips = server.trips.filter((trip) => trip.id !== "t2");
  await openApp();
  assert.equal(hidden("trip-merge-btn"), true);
  server.trips = [{ ...server.trips[0], is_shared: 1 }, { id: "t2", name: "Rome", flights: [] }];
  await openApp();
  assert.equal(getState().selectedTripId, "t1");
  assert.equal(hidden("trip-merge-btn"), true);
});
