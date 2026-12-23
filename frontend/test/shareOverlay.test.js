import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, server, settle } from "./fakeApp.js";
import { net, openApp, signedInDevice } from "./fakeDevice.js";
import { sent } from "./fakePassengers.js";
import "../src/shareOverlay.js";

// The server's Shares.
let shares = [];
const send = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (url !== "/api/trips/shares" || options.method === "POST") return send(url, options);
  return { ok: true, status: 200, text: async () => JSON.stringify({ items: shares }) };
};

const [thisTrip, allTrips, status, list] = ["share-scope-trip", "share-scope-all", "share-status", "share-list"].map(el);
const openShare = async () => { el("trip-share-btn").dispatch("click"); await settle(); };
const pressShare = async (email) => { el("share-email").value = email; el("share-submit-btn").dispatch("click"); await settle(); };
// The browser unchecks the other radio button.
const choose = (radio) => { thisTrip.checked = radio === thisTrip; allTrips.checked = radio === allTrips; };

beforeEach(async () => {
  shares = [];
  await signedInDevice();
  server.trips.push({ id: "t2", name: "Spain <3", start_date: "2999-03-01", end_date: "2999-03-02", flights: [] });
  await openApp();
  sent.length = 0;
  choose(allTrips); // as left by an earlier use
  await openShare();
});

test("sharing starts with this Trip, even after all Trips were shared", async () => {
  assert.equal(thisTrip.checked, true);
  choose(thisTrip);
  await pressShare("ben@example.com");
  assert.deepEqual(sent, [{ email: "ben@example.com", tripId: "t1" }]);
  assert.match(status.textContent, /ben@example.com can now edit/);
});

test("all Trips can be shared", async () => {
  choose(allTrips);
  await pressShare("ben@example.com");
  assert.deepEqual(sent, [{ email: "ben@example.com", tripId: null }]);
});

test("each Share says who and what, and Remove says whose access it ends", async () => {
  shares = [
    { id: "s1", trip_id: "t2", shared_with_email: "ben@example.com", shared_with_display_name: "Ben" },
    { id: "s2", trip_id: null, shared_with_email: "clara@example.com" }
  ];
  await openShare();
  assert.match(list.innerHTML, /Ben \(ben@example\.com\).*Spain &lt;3.*clara@example\.com.*All my trips/s);
  assert.match(list.innerHTML, /data-share-id="s1" aria-label="Remove access for Ben \(ben@example\.com\): Spain &lt;3"/);
});

test("without an email it says what to enter", async () => {
  await pressShare(" ");
  assert.match(status.textContent, /Enter the email address/);
  assert.deepEqual(sent, []);
});

for (const [code, message, expected] of [[404, "User not found.", /Nobody signs in with ben@example\.com/], [409, "Share already exists.", /ben@example\.com already has access/], [400, "You cannot share trips with yourself.", /yourself/]]) {
  test(`a refused Share (${code}) is explained`, async () => {
    Object.assign(net, { fail: "/trips/shares", failMethod: "POST", failWith: [code, message] });
    await pressShare("ben@example.com");
    assert.match(status.textContent, expected);
    assert.equal(el("share-email").value, "ben@example.com");
  });
}
