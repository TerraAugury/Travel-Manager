import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerYes, el, pressUpcoming, server, settle } from "./fakeApp.js";
import { fire, local, net, offlineBanner, openApp, release, signedInDevice, signInFormShown, signOut, stored, timerTick, upcoming } from "./fakeDevice.js";

const { getState, setSelectedTripId } = await import("../src/state.js");
const trip = (id, flights = []) => ({ id, name: id, start_date: "2999-03-01", end_date: "2999-03-10", flights });
const chooseTrip = (id) => { el("trip-select").value = id; el("trip-select").dispatch("change"); };

beforeEach(async () => { alerts.length = 0; await signedInDevice(); });

test("signing out while the app reconnects holds", async () => {
  net.mode = "down";
  await openApp();
  Object.assign(net, { mode: "up", hold: "/auth/me" });
  const reconnecting = fire("online");
  await settle();
  await signOut();
  await release();
  await reconnecting;
  assert.equal(signInFormShown(), true);
  assert.equal(stored.size, 0);
});

for (const path of ["/trips/t2/flights", "/sync/trips"]) {
  test(`a reply to ${path} that arrives after signing out is not stored`, async () => {
    server.trips.push(trip("t2"));
    await openApp();
    net.hold = path;
    if (path === "/sync/trips") { pressUpcoming("del", "next"); await answerYes(); }
    else chooseTrip("t2");
    await settle();
    await signOut();
    await release();
    assert.deepEqual([...stored.keys()], []);
    assert.equal(getState().trips.length, 0);
  });
}

test("signing out does not wait for the server", async () => {
  local.set("tm.today.live.v1:u1", "{}");
  net.hold = "/auth/logout";
  await signOut();
  assert.equal(signInFormShown(), true);
  assert.equal(stored.size, 0);
  assert.equal(local.has("tm.today.live.v1:u1"), false);
  await release();
});

test("a sign-out cut short by closing the app still clears the device at the next start", async () => {
  local.set("tm_sign_out_pending", "1");
  await openApp();
  assert.equal(stored.size, 0);
  assert.equal(signInFormShown(), true);
});

for (const [name, retry] of [["the timer", timerTick], ["returning to the app", () => fire("focus")]]) {
  test(`after a server failure ${name} reconnects without an online event`, async () => {
    net.mode = "broken";
    await openApp();
    await retry();
    assert.equal(offlineBanner(), true);
    net.mode = "up";
    await retry();
    assert.equal(offlineBanner(), false);
  });
}

test("another User on this device never sees the first one's flights", async () => {
  net.session = false;
  await openApp();
  assert.equal(signInFormShown(), true);
  Object.assign(net, { session: true, user: "u2", fail: "/sync/trips" });
  server.trips = [];
  el("login-form").dispatch("submit");
  await settle(80);
  assert.equal(getState().user.id, "u2");
  assert.equal(upcoming(), false);
  assert.equal(stored.has("flights:t1"), false);
});

test("an open Edit form never saves into another Trip when its flight is gone", async () => {
  server.trips.push(trip("t2"));
  await openApp();
  pressUpcoming("edit", "next");
  await settle();
  server.trips.shift();
  net.mode = "down";
  chooseTrip("t2");
  await settle();
  net.mode = "up";
  el("flight-overlay-title").textContent = "Edit Flight";
  await fire("online");
  server.requests = [];
  el("flight-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, []);
  assert.equal(alerts.length, 1);
});

test("a slow reply never shows one Trip's flights under another", async () => {
  server.trips.push(trip("t2", [{ ...server.trips[0].flights[0], id: "other" }]));
  await openApp();
  net.hold = "/trips/t2/flights";
  chooseTrip("t2");
  await settle();
  chooseTrip("t1");
  await settle();
  await release();
  assert.equal(getState().selectedTripId, "t1");
  assert.deepEqual(getState().flights.map((flight) => flight.id), ["next"]);
  setSelectedTripId(null);
});
