import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { fire, net, offlineBanner, openApp, signedInDevice, signInFormShown, signOut, stored, upcoming } from "./fakeDevice.js";

const { getState } = await import("../src/state.js");
const { refreshOfflineCacheFromNetwork } = await import("../src/offlineCacheMaintenance.js");

beforeEach(signedInDevice);

for (const mode of ["down", "broken"]) {
  test(`reopening with the server ${mode} shows the stored Trips without signing in`, async () => {
    net.mode = mode;
    await openApp();
    assert.equal(signInFormShown(), false);
    assert.equal(offlineBanner(), true);
    assert.equal(getState().flights.length, 1);
    assert.equal(upcoming(), true);
  });
}

test("coming back online reconnects by itself", async () => {
  net.mode = "down";
  await openApp();
  net.mode = "up";
  await fire("online");
  assert.equal(offlineBanner(), false);
  assert.equal(getState().token, "tok");
  assert.equal(upcoming(), true);
});

test("coming back online with an ended session asks to sign in", async () => {
  net.mode = "down";
  await openApp();
  Object.assign(net, { mode: "up", session: false });
  await fire("online");
  assert.equal(signInFormShown(), true);
});

test("a session the server rejects asks to sign in, stored Trips or not", async () => {
  net.session = false;
  await openApp();
  assert.equal(signInFormShown(), true);
});

test("reloading with an ended session asks to sign in instead of showing old data", async () => {
  net.session = false;
  await openApp("tok");
  assert.equal(signInFormShown(), true);
  assert.equal(offlineBanner(), false);
  assert.equal(getState().token, null);
});

test("a server failure with nothing stored does not end the session", async () => {
  stored.clear();
  net.mode = "broken";
  await openApp("tok");
  assert.equal(signInFormShown(), true);
  net.mode = "up";
  await openApp();
  assert.equal(net.logouts, 0);
  assert.equal(signInFormShown(), false);
});

test("after signing out, nothing is stored or shown offline", async () => {
  await signOut();
  assert.equal(net.logouts, 1);
  assert.equal(stored.size, 0);
  net.mode = "down";
  await openApp();
  assert.equal(signInFormShown(), true);
});

test("signing out offline holds: the next online start finishes it", async () => {
  net.mode = "down";
  await openApp();
  await signOut();
  assert.equal(stored.size, 0);
  await openApp();
  assert.equal(signInFormShown(), true);
  net.mode = "up";
  await openApp();
  assert.equal(net.logouts, 1);
  assert.equal(signInFormShown(), true);
});

test("the background copy stores nothing once signed out", async () => {
  net.mode = "down";
  await signOut();
  net.mode = "up"; // the server still has the session
  await refreshOfflineCacheFromNetwork().catch(() => {});
  assert.equal(stored.size, 0);
});
