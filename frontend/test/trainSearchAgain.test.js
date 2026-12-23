// Another date or "Leaving after", once trains were searched for: the list follows by itself.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, server, settle } from "./fakeApp.js";
import { openApp, signedInDevice } from "./fakeDevice.js";

const PAUSE = 900; // longer than the app waits for more typing
const CITY = { "Hamburg Hbf": 53.55, "Berlin Hbf": 52.52 };
const side = (name, station, local) => ({ [`${name}StationName`]: station, [`${name}Country`]: "DE", [`${name}Latitude`]: CITY[station], [`${name}Longitude`]: 10, [`${name}Timezone`]: "Europe/Berlin", [`${name}ScheduledLocal`]: local });

let asked = [];
let hold = null; // until it is resolved, a search waits
const send = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!url.startsWith("/api/trains/")) return send(url, options);
  const q = Object.fromEntries(new URL(url, "http://x").searchParams);
  if (url.includes("/search")) { asked.push(`${q.date} ${q.time}`); await hold; }
  const train = { trainNumber: `ICE ${q.time}`, operator: "DB", ...side("departure", "Hamburg Hbf", `${q.date}T${q.time}`), ...side("arrival", "Berlin Hbf", `${q.date}T23:00`), providerTripIds: "id" };
  const body = url.includes("/search") ? { journeys: [{ minutes: 100, trains: [train] }], later: null } : { items: [{ name: q.q, country: "DE", latitude: CITY[q.q], longitude: 10, timezone: "Europe/Berlin" }] };
  return { ok: true, status: 200, text: async () => JSON.stringify(body) };
};
const says = () => el("train-status").textContent;
const list = () => el("train-results").innerHTML;
const set = (id, value) => { el(id).value = value; el(id).dispatch("input"); };
async function choose(name, text) {
  set(`train-${name}`, text);
  await settle(360);
  const option = Object.assign(new Element(), { attributes: { "data-station": "0" } });
  for (const fn of el(`train-${name}-list`).listeners.click) fn({ target: option });
}
async function open() {
  el("train-form").dispatch("reset"); // a browser does this when Add train is pressed
  el("add-train-btn").dispatch("click");
  await Promise.all([choose("from", "Hamburg Hbf"), choose("to", "Berlin Hbf")]);
  set("train-date", "2999-02-02");
}
async function search() {
  await open();
  el("train-search-btn").dispatch("click");
  await settle();
}
function enter(id) {
  let refused = false;
  for (const fn of el(id).listeners.keydown || []) fn({ key: "Enter", target: el(id), preventDefault() { refused = true; } });
  return refused;
}

beforeEach(async () => {
  [asked, hold] = [[], null];
  await signedInDevice();
  for (const id of ["train-form", "add-train-btn", "close-train-overlay", "train-search-btn", "train-results", "train-from", "train-to", "train-from-list", "train-to-list", "train-date", "train-after", "train-manual-btn", "train-again-btn"]) el(id).listeners = {};
  await openApp();
});

test("another time searches again, once, when the typing is over", async () => {
  await search();
  assert.match(list(), /ICE 08:00/);
  set("train-after", "18:00");
  assert.deepEqual([list(), says()], ["", "Looking for trains…"]);
  await settle(100);
  set("train-after", "18:30");
  await settle(PAUSE);
  assert.deepEqual(asked, ["2999-02-02 08:00", "2999-02-02 18:30"]);
  assert.match(list(), /ICE 18:30/);
  assert.equal(says(), "Choose your train.");
});

test("another date does too, also while the first search is still on its way", async () => {
  let release;
  hold = new Promise((resolve) => { release = resolve; });
  await search();
  set("train-date", "2999-02-05");
  hold = null;
  release();
  await settle(PAUSE);
  assert.deepEqual(asked, ["2999-02-02 08:00", "2999-02-05 08:00"]);
  assert.match(list(), /ICE 08:00/);
});

test("before the first search, and after leaving it, nothing is searched for", async () => {
  await open();
  set("train-after", "17:00");
  await settle(PAUSE);
  assert.deepEqual([asked, says()], [[], ""]);
  for (const leave of ["train-manual-btn", "close-train-overlay"]) {
    asked = [];
    await search();
    set("train-after", "18:00");
    el(leave).dispatch("click");
    await settle(PAUSE);
    assert.deepEqual(asked, ["2999-02-02 08:00"], leave);
  }
});

test("Enter in the date or the time finds trains, and saves nothing", async () => {
  await open();
  server.requests = [];
  set("train-after", "17:00");
  assert.equal(enter("train-after"), true);
  await settle();
  assert.deepEqual([asked, server.requests], [["2999-02-02 17:00"], []]);
  assert.match(list(), /ICE 17:00/);
  set("train-date", "2999-02-06");
  assert.equal(enter("train-date"), true); // at once, and not again after the pause
  await settle(PAUSE);
  assert.deepEqual(asked, ["2999-02-02 17:00", "2999-02-06 17:00"]);
  el("train-manual-btn").dispatch("click");
  assert.equal(enter("train-date"), false); // there, Enter saves
});
