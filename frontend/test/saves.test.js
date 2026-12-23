import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerYes, el, pressUpcoming, server, settle, typeDeparture } from "./fakeApp.js";
import { net, release, signedInDevice, signOut } from "./fakeDevice.js";

const { getState } = await import("../src/state.js");
async function submit(form) { typeDeparture(); el(form).dispatch("submit"); await settle(80); }

beforeEach(async () => { alerts.length = 0; await signedInDevice(); server.requests = []; });

test("a new Trip is selected, so the next flight is saved in it", async () => {
  assert.equal(getState().selectedTripId, "t1");
  await submit("trip-form");
  assert.equal(getState().selectedTripId, "new1");
  assert.deepEqual(getState().flights, []);
  el("flight-overlay-title").textContent = "Add Flight";
  await submit("flight-form");
  assert.deepEqual(server.requests, ["POST /trips", "POST /trips/new1/flights"]);
});

test("a refused save shows the server's reason and keeps the form open", async () => {
  el("flight-overlay-title").textContent = "Add Flight";
  el("flight-overlay").classList.remove("hidden");
  Object.assign(net, { fail: "/trips/t1/flights", failMethod: "POST", failWith: [400, "Invalid IATA code."] });
  await submit("flight-form");
  assert.deepEqual(alerts, ["Invalid IATA code."]);
  assert.equal(el("flight-overlay").classList.contains("hidden"), false);
});

for (const [name, failure, message] of [
  ["a server failure", { fail: "/trips", failMethod: "POST" }, "The server had a problem. Please try again."],
  ["a lost connection", { mode: "down" }, "The server could not be reached. Check your connection and try again."]
]) {
  test(`${name} while saving is explained`, async () => {
    Object.assign(net, failure);
    await submit("trip-form");
    assert.deepEqual(alerts, [message]);
  });
}

test("a failed delete is explained", async () => {
  Object.assign(net, { fail: "/trips/t1/flights/next", failMethod: "DELETE", failWith: [404, "Flight not found."] });
  pressUpcoming("del", "next");
  await answerYes();
  assert.deepEqual(alerts, ["Flight not found."]);
});

test("a wrong password is explained in the sign-in form", async () => {
  await signOut();
  Object.assign(net, { fail: "/auth/login", failWith: [401, "Invalid email or password."] });
  await submit("login-form");
  assert.equal(el("login-status-msg").textContent, "Invalid email or password.");
  assert.deepEqual(alerts, []);
});

for (const [form, path] of [["flight-form", "/trips/t1/flights"], ["hotel-form", "/trips/t1/hotels"], ["trip-form", "/trips"]]) {
  test(`tapping Save twice in ${form} saves once`, async () => {
    el("flight-overlay-title").textContent = "Add Flight";
    net.hold = path;
    typeDeparture();
    el(form).dispatch("submit");
    el(form).dispatch("submit");
    await settle();
    el(form).dispatch("submit");
    await settle();
    await release();
    assert.deepEqual(server.requests, [`POST ${path}`]);
    assert.deepEqual(alerts, []);
    await submit(form); // a next one is saved again
    assert.equal(server.requests.length, 2);
  });
}

test("Save works again after a refused save", async () => {
  Object.assign(net, { fail: "/trips", failMethod: "POST", failWith: [400, "name is required."] });
  await submit("trip-form");
  net.fail = "";
  await submit("trip-form");
  assert.deepEqual(server.requests, ["POST /trips"]);
  assert.equal(alerts.length, 1);
});

test("a second flight can be saved while the screens still refresh after the first", async () => {
  el("flight-overlay-title").textContent = "Add Flight";
  net.hold = "/sync/trips";
  await submit("flight-form");
  await submit("flight-form");
  await release();
  assert.equal(server.requests.length, 2);
});

test("deleting a flight again before the first delete is answered deletes once, without an error", async () => {
  net.hold = "/trips/t1/flights/next";
  pressUpcoming("del", "next");
  await answerYes();
  pressUpcoming("del", "next");
  await answerYes();
  await release();
  assert.deepEqual(server.requests, ["DELETE /trips/t1/flights/next"]);
  assert.deepEqual(alerts, []);
});
