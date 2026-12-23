// Trains on the Today screen, in the whole app.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, pressTab, server, settle, tabs } from "./fakeApp.js";
import { net, openApp, signedInDevice } from "./fakeDevice.js";
import { trainRow } from "./trains.js";

const { todayDay } = await import("../src/flight.js");
const html = () => el("today-flights").innerHTML;
const text = () => html().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const at = (time, day = 0) => `${todayDay(day)}T${time}`;
const LIVE = { known: true, cancelled: false, departureLocal: at("09:01"), departurePlatform: "14", arrivalLocal: at("14:48"), arrivalPlatform: "19" };
const live = (change, liveAt = 1000) => ({ live_json: JSON.stringify({ ...LIVE, ...change }), live_at: liveAt });
const ice = (more = {}) => trainRow("ICE 585", ["Hamburg Hbf", at("09:01")], ["München Hbf", at("14:41")], ["Anna"], { id: "ice", ...more });

// What the server answers to a refresh: [status, body].
let answer = null;
const asked = [];
const send = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!url.endsWith("/live")) return send(url, options);
  asked.push(url);
  return { ok: answer[0] < 400, status: answer[0], text: async () => JSON.stringify(answer[1]) };
};
async function show(...trains) {
  server.trips[0].trains = trains;
  await openApp();
  await pressTab(tabs[1]);
}
async function pressRefresh(id) {
  const [, tripId] = new RegExp(`data-refresh-train="${id}" data-trip-id="([^"]*)"`).exec(html());
  el("today-flights").onclick({ target: Object.assign(new Element(), { attributes: { "data-refresh-train": id, "data-trip-id": tripId } }) });
  await settle();
}

beforeEach(async () => {
  asked.length = 0;
  await signedInDevice();
  net.user = `u${Math.random()}`; // the screen remembers live statuses per User
});

test("a late train shows its time now, how late it is, and its platforms", async () => {
  await show(ice(live()));
  assert.match(text(), /Hamburg Hbf 09:01 5h 40m München Hbf 14:41 now 14:48 late/);
  assert.match(text(), /Delayed by 7 min .*Hamburg Hbf platform 14 München Hbf platform 19/);
  assert.match(text(), /Refresh status of ICE 585 Updated \d\d:\d\d/);
});

test("a punctual train is on time, also when it runs a little early", async () => {
  await show(ice(live({ arrivalLocal: at("14:41") })));
  assert.match(text(), /On time/);
  assert.doesNotMatch(text(), /late|early/);
  await show(ice(live({ arrivalLocal: at("14:39") })));
  assert.match(text(), /now 14:39 early .*On time/);
});

test("a cancelled train says so, without a time", async () => {
  await show(ice(live({ cancelled: true })));
  assert.match(text(), /Cancelled/);
  assert.doesNotMatch(text(), /late|Delayed|On time/);
});

test("without live data it says so, and still shows a planned platform", async () => {
  await show(ice(live({ known: false, departureLocal: null, arrivalLocal: null, arrivalPlatform: null })));
  assert.match(text(), /No live status for this train Hamburg Hbf platform 14/);
});

test("a train typed by hand without a location has nothing to refresh", async () => {
  await show(ice({ departure_latitude: null, departure_longitude: null }));
  assert.match(text(), /ICE 585/);
  assert.doesNotMatch(html(), /data-refresh-train/);
});

test("a refresh shows and announces the news; one that fails keeps what was known", async () => {
  await show(ice(live()));
  answer = [200, { live: { ...LIVE, arrivalLocal: at("14:56") }, liveAt: Date.now() }];
  await pressRefresh("ice");
  assert.deepEqual(asked, ["/api/trips/t1/trains/ice/live"]);
  assert.match(text(), /now 14:56 late .*Delayed by 15 min/);
  assert.match(el("today-news").textContent, /^ICE 585\. Delayed by 15 min\. Updated/);
  answer = [502, { error: "x" }];
  await pressRefresh("ice");
  assert.match(text(), /Delayed by 15 min .*Could not get the live status\. Try again\./);
});

test("a newer status from someone else's refresh replaces an older one", async () => {
  await show(ice(live()));
  answer = [200, { live: LIVE, liveAt: 2000 }];
  await pressRefresh("ice");
  await show(ice(live({ cancelled: true }, 3000)));
  assert.match(text(), /Cancelled/);
});

test("a change shows the status of each train, with its times at the change", async () => {
  await show(
    trainRow("ICE 175", ["Hamburg Hbf", at("09:34")], ["Berlin Südkreuz", at("11:35")], ["Anna"], { id: "a", ...live({ arrivalLocal: at("11:40") }) }),
    trainRow("ICE 1507", ["Berlin Südkreuz", at("11:43")], ["München Hbf", at("15:31")], ["Anna"], { id: "b" })
  );
  assert.match(text(), /ICE 175 Delayed by 5 min Arrives Berlin Südkreuz 11:35 now 11:40 late .*ICE 1507 Departs Berlin Südkreuz 11:43/);
});

test("trains are counted and shown also when the flights cannot be loaded", async () => {
  server.today = [];
  net.fail = "/flights/today";
  await show(ice(), trainRow("EC 17", ["Zürich HB", at("09:33", 1)], ["Milano Centrale", at("12:51", 1)], ["Anna"]), trainRow("EC 18", ["Zürich HB", at("09:33", 4)], ["Milano Centrale", at("12:51", 4)], ["Anna"]));
  assert.equal(el("today-summary").textContent, "2 trains today and tomorrow");
  assert.match(text(), /ICE 585.*EC 17/);
  assert.doesNotMatch(text(), /EC 18/);
});

test("after a train is corrected, the status of the old one is gone", async () => {
  await show(ice());
  answer = [200, { live: LIVE, liveAt: Date.now() }];
  await pressRefresh("ice");
  assert.match(text(), /Delayed by 7 min/);
  await show(ice({ departure_scheduled_local: at("08:01"), arrival_scheduled_local: at("13:41") }));
  assert.match(text(), /Hamburg Hbf 08:01/);
  assert.doesNotMatch(text(), /Delayed|late|platform/);
});
