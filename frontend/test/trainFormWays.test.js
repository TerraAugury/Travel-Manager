// What people do with the train form besides filling it in from top to bottom.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, pressCard, server, settle } from "./fakeApp.js";
import { net, openApp, signedInDevice } from "./fakeDevice.js";
import { sent } from "./fakePassengers.js";
import { trainRow } from "./trains.js";

const { setSelectedTripId } = await import("../src/state.js");

const HAMBURG = { name: "Hamburg Hbf", country: "DE", latitude: 53.5524, longitude: 10.0075, timezone: "Europe/Berlin" };
const BERLIN = { name: "Berlin Südkreuz", country: "DE", latitude: 52.475, longitude: 13.365, timezone: "Europe/Berlin" };
const end = (side, station, time) => ({ [`${side}StationName`]: station.name, [`${side}Country`]: null, [`${side}Latitude`]: station.latitude + 0.01, [`${side}Longitude`]: station.longitude, [`${side}Timezone`]: "Europe/Berlin", [`${side}ScheduledLocal`]: `2999-02-02T${time}` });
const FOUND = { journeys: [{ minutes: 121, trains: [{ trainNumber: "ICE 175", operator: "DB", ...end("departure", HAMBURG, "09:34"), ...end("arrival", BERLIN, "11:35"), providerTripIds: "id" }] }], later: null };

// hold.search, hold.at: until released, such a request waits.
let hold = {};
let stations = [];
const send = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!url.startsWith("/api/trains/")) return send(url, options);
  const kind = url.includes("/search") ? "search" : url.includes("at=") ? "at" : "names";
  await hold[kind]?.promise;
  const q = new URL(url, "http://x").searchParams.get("q")?.toLowerCase();
  const body = kind === "search" ? FOUND : { items: kind === "at" ? [HAMBURG] : stations.filter(({ name, find }) => (find || name.toLowerCase()).includes(q)) };
  return { ok: true, status: 200, text: async () => JSON.stringify(body) };
};
const wait = (kind) => { hold[kind] = Promise.withResolvers?.() || (() => { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; })(); };
const mode = () => el("train-form").dataset.mode;
const says = () => el("train-status").textContent;
const set = (id, value, event = "input") => { el(id).value = value; el(id).dispatch(event); };
const click = async (id) => { el(id).dispatch("click"); await settle(); };
// Taps the first station offered.
async function choose(side, text) {
  set(`train-${side}`, text);
  await settle(360);
  const option = Object.assign(new Element(), { attributes: { "data-station": "0" } });
  for (const fn of el(`train-${side}-list`).listeners.click) fn({ target: option });
}
async function search() {
  await click("add-train-btn");
  await Promise.all([choose("from", "Hamburg Hbf"), choose("to", "Berlin Südkreuz")]);
  set("train-date", "2999-02-02");
  await click("train-search-btn");
}
async function pick() {
  const button = Object.assign(new Element(), { attributes: { "data-journey": "0" } });
  for (const fn of el("train-results").listeners.click) fn({ target: button });
  await settle();
}
const save = async () => { sent.length = 0; server.requests = []; el("train-form").dispatch("submit"); await settle(); };

beforeEach(async () => {
  hold = {};
  stations = [HAMBURG, BERLIN];
  await signedInDevice();
  for (const id of ["train-form", "add-train-btn", "train-search-btn", "train-results", "train-from", "train-to", "train-from-list", "train-to-list", "train-arrival", "train-date", "train-after", "train-manual-btn", "train-again-btn"]) el(id).listeners = {};
  await openApp();
});

for (const [id, value, said] of [["train-date", "2999-02-05", "Looking for trains…"], ["train-after", "17:00", "Looking for trains…"], ["train-from", "Bonn", ""]]) {
  test(`after ${id} changed, the trains of the search before cannot be chosen`, async () => {
    await search();
    assert.match(el("train-results").innerHTML, /ICE 175/);
    set(id, value);
    assert.deepEqual([el("train-results").innerHTML, says()], ["", said]);
  });
}

test("the chosen journey says on which day it is", async () => {
  await search();
  await pick();
  assert.match(el("train-picked").innerHTML, /Sat 2 Feb 2999/);
});

test("someone who goes on by hand is not taken back by a late answer", async () => {
  wait("search");
  await search();
  assert.equal(says(), "Looking for trains…");
  await click("train-manual-btn");
  hold.search.resolve();
  await settle();
  assert.deepEqual([mode(), says(), el("train-search-btn").disabled], ["manual", "", false]);

  hold = {};
  await search();
  wait("at");
  await pick();
  assert.equal(says(), "Getting the stations…");
  await click("train-manual-btn");
  hold.at.resolve();
  await settle();
  assert.deepEqual([mode(), says()], ["manual", ""]);
});

test("moving a saved train to another day moves its arrival too", async () => {
  server.trips[0].trains = [trainRow("NJ 1", ["Wien Hbf", "2999-02-02T21:00"], ["Roma Termini", "2999-02-03T09:10"], [], { id: "nj" })];
  await openApp();
  pressCard("edit-train", "nj");
  await settle();
  set("train-date", "");
  set("train-date", "2999-02-27");
  await save();
  assert.deepEqual([sent[0].departureScheduledLocal, sent[0].arrivalScheduledLocal], ["2999-02-27T21:00", "2999-02-28T09:10"]);
});

test("a station whose name was typed in full counts as picked", async () => {
  await click("add-train-btn");
  set("train-from", "hamburg hbf");
  el("train-from").dispatch("change"); // left at once, before the suggestions arrive
  await choose("to", "Berlin Südkreuz");
  set("train-date", "2999-02-02");
  await click("train-search-btn");
  assert.match(el("train-results").innerHTML, /ICE 175/);
});

test("a station that comes without a country asks for it", async () => {
  stations = [{ ...HAMBURG, country: null }, BERLIN];
  await click("add-train-btn");
  await choose("from", "Hamburg Hbf");
  await choose("to", "Berlin Südkreuz");
  await click("train-manual-btn");
  assert.equal(el("train-from-country-field").classList.contains("hidden"), false);
  for (const [id, value] of Object.entries({ "train-date": "2999-02-02", "train-time": "09:34", "train-number": "ICE 175", "train-from-country": "DE", "train-arrival": "" })) el(id).value = value;
  await save();
  assert.deepEqual([sent[0].trains[0].departureCountry, sent[0].trains[0].departureLatitude], ["DE", 53.5524]);
});

test("when the session ends, the train form closes with it", async () => {
  await click("add-train-btn");
  assert.equal(el("train-overlay").getAttribute("aria-hidden"), "false");
  net.session = false;
  el("trip-select").value = "t1";
  el("trip-select").dispatch("change");
  await settle();
  assert.equal(el("train-overlay").getAttribute("aria-hidden"), "true");
});

test("stations are offered under the field, also under another name than the one typed", async () => {
  stations = [{ ...HAMBURG, name: "Zürich HB", country: "CH", find: "zurich" }, { ...BERLIN, name: "<b>Z</b>", country: null, find: "zurich" }];
  await click("add-train-btn");
  set("train-from", "Zurich");
  await settle(360);
  const html = el("train-from-list").innerHTML;
  assert.match(html, /<button type="button" class="station-option" data-station="0">Zürich HB <span class="hint">Switzerland<\/span>/);
  assert.match(html, /&lt;b&gt;Z/);
  await choose("from", "Zurich");
  assert.deepEqual([el("train-from").value, el("train-from-list").innerHTML], ["Zürich HB", ""]);
});

test("when there is no such station, the field says so", async () => {
  await click("add-train-btn");
  set("train-from", "Xyz");
  await settle(360);
  assert.match(el("train-from-list").innerHTML, /No station found/);
});

test("a full name that two stations share is not chosen for the User", async () => {
  stations = [{ ...HAMBURG, name: "Neustadt", country: "DE" }, { ...BERLIN, name: "Neustadt", country: "AT" }];
  await click("add-train-btn");
  set("train-from", "Neustadt");
  await settle(360);
  el("train-from").dispatch("change");
  await click("train-search-btn");
  assert.match(says(), /Choose From/);
});

test("an arrival that was corrected by hand stays when the day changes after it", async () => {
  server.trips[0].trains = [trainRow("NJ 1", ["Wien Hbf", "2999-02-18T21:00"], ["Roma Termini", "2999-02-19T09:10"], [], { id: "nj" })];
  await openApp();
  pressCard("edit-train", "nj");
  await settle();
  set("train-arrival", "2999-02-21T09:10");
  set("train-date", "2999-02-20");
  await save();
  assert.deepEqual([sent[0].departureScheduledLocal, sent[0].arrivalScheduledLocal], ["2999-02-20T21:00", "2999-02-21T09:10"]);
});

test("a new train goes to the Trip its form was opened in, also when the lists then select another", async () => {
  await search();
  await pick();
  setSelectedTripId("other"); // as a refresh does when the Trip is over and past Trips are hidden
  await save();
  assert.deepEqual(server.requests, ["POST /trips/t1/trains"]);
});
