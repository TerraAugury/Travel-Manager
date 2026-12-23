// Two Users on one device, slow and silent servers, and a session that ends during use.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, el, server, settle } from "./fakeApp.js";
import { net, offlineBanner, openApp, release, signedInDevice, signInFormShown, signOut, stored, upcoming } from "./fakeDevice.js";

const { getState } = await import("../src/state.js");
const { todayDay } = await import("../src/flight.js");
const { refreshOfflineCacheFromNetwork } = await import("../src/offlineCacheMaintenance.js");
const flight = (id, day = "2999-02-01") => ({
  id, flight_number: id.toUpperCase(), passenger_names: ["Alice"], created_at: "2026-01-01 08:00:00", departure_airport_code: "FRA",
  arrival_airport_code: "LHR", departure_scheduled: `${day}T08:00:00.000Z`, departure_scheduled_local: `${day}T08:00`
});
async function signInAsB() {
  server.trips = [];
  Object.assign(net, { user: "u2", session: true });
  el("login-form").dispatch("submit");
  await settle(80);
  assert.equal(getState().user.id, "u2");
}
const today = () => el("today-flights").innerHTML + el("today-empty").innerHTML;
async function openToday() {
  server.trips[0].flights.push(flight("aaa1", todayDay()));
  el("screen-today").classList.add("active-screen");
  await openApp();
  await settle();
  assert.match(today(), /AAA1/);
}

beforeEach(async () => {
  alerts.length = 0;
  el("screen-today").classList.remove("active-screen");
  el("today-flights").innerHTML = "";
  await signedInDevice();
  server.requests = [];
  net.asked = [];
});

test("Next flight is emptied on sign-out", async () => {
  await openToday();
  await signOut();
  assert.doesNotMatch(today(), /AAA1/);
});

test("a late reply for Next flight is not shown to the next User", async () => {
  await openToday();
  net.hold = "/flights/today";
  const reopened = openApp();
  await settle();
  await signOut();
  const held = net.hold;
  net.hold = "";
  await signInAsB();
  net.hold = held;
  await release();
  await reopened;
  assert.doesNotMatch(today(), /AAA1/);
});

test("late replies for the first User are not stored for the second", async () => {
  net.hold = "/sync/trips";
  el("trip-form").dispatch("submit"); // any save refreshes the export
  await settle(60);
  await signOut();
  net.hold = "";
  await signInAsB();
  await release();
  assert.deepEqual(stored.get("legacyTrips"), []);
  assert.equal(stored.get("user").id, "u2");
});

test("a late background copy of the first User does not replace the second's data", async () => {
  net.hold = "/auth/me";
  const copying = refreshOfflineCacheFromNetwork().catch(() => {});
  await settle();
  await signOut();
  net.hold = "";
  await signInAsB();
  await release();
  await copying;
  assert.equal(stored.get("user").id, "u2");
});

test("a server that never answers: stored Trips show after the first timeout", async () => {
  net.mode = "hang";
  net.asked = [];
  void openApp();
  await settle(120);
  assert.equal(signInFormShown(), false);
  assert.equal(el("app-panel").classList.contains("hidden"), false);
  assert.equal(offlineBanner(), true);
  assert.equal(upcoming(), true);
  assert.equal(getState().flights.length, 1);
  assert.deepEqual(net.asked.filter((path) => path !== "/auth/me"), []);
});

for (const [name, act] of [["saving", () => el("trip-form").dispatch("submit")], ["choosing a Trip", () => { el("trip-select").value = "t1"; el("trip-select").dispatch("change"); }]]) {
  test(`${name} with an ended session shows the sign-in form`, async () => {
    el("add-flight-btn").dispatch("click");
    net.session = false;
    act();
    await settle(60);
    assert.equal(signInFormShown(), true);
    assert.equal(el("login-status-msg").textContent, "Session expired, please log in again");
    assert.equal(el("flight-overlay").classList.contains("hidden"), true);
    assert.equal(getState().token, null);
    assert.deepEqual(alerts, []);
  });
}

test("the shares of the first User are not shown to the second", async () => {
  const { refreshTripShareSummary } = await import("../src/tripShareSummary.js");
  const answer = globalThis.fetch;
  globalThis.fetch = async (url, options) => (url === "/api/trips/shares"
    ? (options.headers.Authorization.endsWith("a") ? { ok: true, text: async () => '{"items":[{"trip_id":null,"shared_with_email":"friend@example.com"}]}' } : new Promise(() => {}))
    : answer(url, options));
  try {
    await refreshTripShareSummary("token-a", "t1");
    assert.match(el("trip-share-summary").innerHTML, /friend/);
    void refreshTripShareSummary("token-b", "t1");
    void refreshTripShareSummary("token-b", "t1");
    assert.doesNotMatch(el("trip-share-summary").innerHTML, /friend/);
  } finally {
    globalThis.fetch = answer;
  }
});

test("a late refusal for the first User does not sign out the second", async () => {
  Object.assign(net, { hold: "/trips", fail: "/trips", failMethod: "POST", failWith: [401, "Missing bearer token."] });
  el("trip-form").dispatch("submit");
  await settle();
  await signOut();
  Object.assign(net, { hold: "", fail: "" });
  await signInAsB();
  await release();
  assert.equal(getState().user?.id, "u2");
  assert.deepEqual(alerts, []);
});

test("a late refusal does not sign out a User who has signed in again", async () => {
  Object.assign(net, { hold: "/trips", fail: "/trips", failMethod: "POST", failWith: [401, "Missing bearer token."] });
  el("trip-form").dispatch("submit");
  await settle();
  Object.assign(net, { hold: "", session: false });
  el("trip-select").value = "t1";
  el("trip-select").dispatch("change");
  await settle(60);
  assert.equal(signInFormShown(), true);
  Object.assign(net, { fail: "", session: true });
  el("login-form").dispatch("submit");
  await settle(80);
  await release();
  assert.equal(signInFormShown(), false);
});

test("when only the first request is answered, the rest comes from the device at once", async () => {
  const answer = globalThis.fetch;
  net.impatient = true;
  globalThis.fetch = (url, options) => {
    if (url === "/api/auth/me") return answer(url, options);
    if (url.startsWith("/api/")) net.mode = "hang";
    return answer(url, options);
  };
  try {
    net.asked = [];
    void openApp();
    await settle(110);
    assert.equal(upcoming(), true);
    assert.equal(offlineBanner(), true);
    assert.equal(net.asked.some((path) => path.startsWith("/trips/t1") || path === "/sync/trips"), false);
  } finally {
    globalThis.fetch = answer;
  }
});

test("a session refused while the app starts shows the sign-in form", async () => {
  Object.assign(net, { fail: "/trips", failWith: [401, "Invalid or expired token."] });
  await openApp();
  await settle();
  assert.equal(signInFormShown(), true);
});

test("every request has a time limit", async () => {
  net.unlimited = [];
  await openApp();
  el("trip-form").dispatch("submit");
  await settle(60);
  await signOut();
  await signInAsB();
  assert.deepEqual(net.unlimited, []);
});
