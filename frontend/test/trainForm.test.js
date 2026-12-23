// Adding and editing trains, in the real app on a fake page.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, el, pressCard, server, settle } from "./fakeApp.js";
import { openApp, signedInDevice } from "./fakeDevice.js";
import { sent, tap } from "./fakePassengers.js";
import { trainRow } from "./trains.js";

const STATIONS = {
  Hamburg: { name: "Hamburg Hbf", country: "DE", latitude: 53.5524, longitude: 10.0075, timezone: "Europe/Berlin" },
  Muenchen: { name: "München Hbf", country: "DE", latitude: 48.1402, longitude: 11.5583, timezone: "Europe/Berlin" },
  "52.475,13.365": { name: "Berlin Südkreuz", country: "DE", latitude: 52.475, longitude: 13.365, timezone: "Europe/Berlin" }
};
const end = (side, { name, latitude, longitude }, time) => ({ [`${side}StationName`]: name, [`${side}Country`]: null, [`${side}Latitude`]: latitude, [`${side}Longitude`]: longitude, [`${side}Timezone`]: "Europe/Berlin", [`${side}ScheduledLocal`]: `2999-02-02T${time}` });
const train = (trainNumber, from, departs, to, arrives) => ({ trainNumber, operator: "DB", ...end("departure", STATIONS[from], departs), ...end("arrival", STATIONS[to], arrives), providerTripIds: `id ${trainNumber}` });
const DIRECT = { minutes: 340, trains: [train("ICE 585", "Hamburg", "09:01", "Muenchen", "14:41")] };
const CHANGE = { minutes: 357, trains: [train("ICE 175", "Hamburg", "09:34", "52.475,13.365", "11:35"), train("ICE 1507", "52.475,13.365", "11:43", "Muenchen", "15:31")] };

// answer: what the search says; a pair is an error. hold: until it is called, the search waits.
const net = { answer: { journeys: [], later: null }, stations: true, asked: [], hold: null };
const send = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!url.startsWith("/api/trains/")) return send(url, options);
  const { pathname, searchParams } = new URL(url, "http://x");
  const reply = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
  if (pathname.endsWith("/stations")) {
    if (!net.stations) return reply(503, { error: "Train search is not set up on this server." });
    const station = STATIONS[searchParams.get("q") || searchParams.get("at")];
    return reply(200, { items: station ? [station] : [] });
  }
  net.asked.push(Object.fromEntries(searchParams));
  const { answer } = net;
  if (net.hold) await net.hold;
  return Array.isArray(answer) ? reply(answer[0], { error: answer[1] }) : reply(200, answer);
};

const mode = () => el("train-form").dataset.mode;
const says = () => el("train-status").textContent;
const isOpen = () => el("train-overlay").getAttribute("aria-hidden") === "false";
const set = (id, value, event = "input") => { el(id).value = value; el(id).dispatch(event); };
// Taps the first station offered.
async function choose(side, text) {
  set(`train-${side}`, text);
  await settle(360);
  const option = Object.assign(new Element(), { attributes: { "data-station": "0" } });
  for (const fn of el(`train-${side}-list`).listeners.click) fn({ target: option });
}
async function search() {
  el("add-train-btn").dispatch("click");
  await Promise.all([choose("from", "Hamburg"), choose("to", "Muenchen")]);
  Object.assign(el("train-date"), { value: "2999-02-02" });
  Object.assign(el("train-after"), { value: "09:00" });
  el("train-search-btn").dispatch("click");
  await settle();
}
async function pick(index) {
  const button = Object.assign(new Element(), { attributes: { "data-journey": String(index) } });
  for (const fn of el("train-results").listeners.click) fn({ target: button });
  await settle();
}
const save = async () => { sent.length = 0; server.requests = []; el("train-form").dispatch("submit"); await settle(); };

beforeEach(async () => {
  Object.assign(net, { answer: { journeys: [DIRECT, CHANGE], later: null }, stations: true, asked: [], hold: null });
  await signedInDevice();
  for (const id of ["train-form", "add-train-btn", "train-search-btn", "train-results", "train-from", "train-to", "train-from-list", "train-to-list", "train-manual-btn", "train-again-btn", "close-train-overlay"]) el(id).listeners = {};
  for (const id of ["train-number", "train-operator", "train-booking", "train-time", "train-arrival", "train-date", "train-from", "train-to", "train-from-country", "train-to-country"]) el(id).value = "";
  await openApp();
  alerts.length = 0;
});

test("a search asks for trains between the chosen stations, on the clock of the first one", async () => {
  await search();
  assert.deepEqual(net.asked, [{ from: "53.5524,10.0075", to: "48.1402,11.5583", date: "2999-02-02", time: "09:00", tz: "Europe/Berlin" }]);
  assert.equal(el("train-from").value, "Hamburg Hbf");
  assert.match(el("train-results").innerHTML, /ICE 585.*ICE 175, ICE 1507/s);
  assert.equal(mode(), "search");
});

test("without a station from the list or a date, it says what is missing and does not search", async () => {
  el("add-train-btn").dispatch("click");
  set("train-from", "Hambur");
  el("train-search-btn").dispatch("click");
  assert.equal(says(), "⚠ Choose From, To and the date first. Pick each station from the list.");
  assert.deepEqual(net.asked, []);
});

test("a journey with a change is saved as two trains, together, with one booking for all", async () => {
  await search();
  await pick(1);
  assert.equal(mode(), "picked");
  assert.match(el("train-picked").innerHTML, /ICE 175.*Berlin Südkreuz.*ICE 1507/s);
  el("train-booking").value = "R1";
  tap("train", "Alice");
  await save();
  assert.deepEqual(server.requests, ["POST /trips/t1/trains"]);
  const [{ trains }] = sent;
  assert.deepEqual(trains.map((row) => [row.trainNumber, row.departureStationName, row.arrivalStationName, row.arrivalCountry, row.bookingReference, row.passengerNames, row.providerTripIds]),
    [["ICE 175", "Hamburg Hbf", "Berlin Südkreuz", "DE", "R1", ["Alice"], "id ICE 175"], ["ICE 1507", "Berlin Südkreuz", "München Hbf", "DE", "R1", ["Alice"], "id ICE 1507"]]);
  assert.equal(isOpen(), false);
});

test("saving before a train is chosen says so", async () => {
  await search();
  await save();
  assert.deepEqual([server.requests, says()], [[], "⚠ Choose a train from the list, or enter it by hand."]);
});

test("later trains are added below the first ones", async () => {
  net.answer = { journeys: [DIRECT], later: "NEXT" };
  await search();
  net.answer = { journeys: [CHANGE], later: null };
  await pick("later");
  assert.equal(net.asked[1].cursor, "NEXT");
  assert.match(el("train-results").innerHTML, /ICE 585.*data-journey="1".*ICE 175/s);
  assert.doesNotMatch(el("train-results").innerHTML, /Later trains/);
});

for (const [what, answer, message] of [
  ["finds nothing", { journeys: [], later: null }, "⚠ No trains found. Enter the train by hand."],
  ["is not set up", [503, "Train search is not set up on this server."], "⚠ Train search is not set up on this server. Enter the train by hand."],
  ["fails", [502, "The train service did not answer. Try again, or enter the train by hand."], "⚠ The train service did not answer. Try again, or enter the train by hand."]
]) {
  test(`when the search ${what}, the train can be entered by hand with what was typed`, async () => {
    net.answer = answer;
    await search();
    assert.deepEqual([mode(), says()], ["manual", message]);
    Object.assign(el("train-number"), { value: "ICE 585" });
    Object.assign(el("train-time"), { value: "09:01" });
    await save();
    const [{ trains: [row] }] = sent;
    assert.deepEqual([row.departureStationName, row.departureCountry, row.departureLatitude, row.departureTimezone, row.departureScheduledLocal, row.arrivalScheduledLocal, row.providerTripIds],
      ["Hamburg Hbf", "DE", 53.5524, "Europe/Berlin", "2999-02-02T09:01", null, null]);
  });
}

test("without a station search the form goes to manual entry, and a typed station needs its country", async () => {
  net.stations = false;
  el("add-train-btn").dispatch("click");
  set("train-from", "Annecy");
  await settle(360);
  assert.deepEqual([mode(), says()], ["manual", "⚠ Train search is not set up on this server. Enter the train by hand."]);
  for (const [id, value] of Object.entries({ "train-to": "Lyon", "train-number": "TER 1", "train-date": "2999-02-02", "train-time": "09:00", "train-to-country": "FR" })) el(id).value = value;
  await save();
  assert.deepEqual([server.requests, says()], [[], "⚠ Still needed: country of the station Annecy."]);
  el("train-from-country").value = "FR";
  await save();
  const [{ trains: [row] }] = sent;
  assert.deepEqual([row.departureStationName, row.departureCountry, row.departureLatitude, row.departureTimezone], ["Annecy", "FR", null, null]);
});

test("changing the text of a chosen station forgets where that was", async () => {
  await search();
  el("train-manual-btn").dispatch("click");
  set("train-from", "Hamburg-Altona");
  Object.assign(el("train-from-country"), { value: "DE" });
  Object.assign(el("train-number"), { value: "ICE 1" });
  Object.assign(el("train-time"), { value: "09:01" });
  await save();
  assert.deepEqual([sent[0].trains[0].departureStationName, sent[0].trains[0].departureLatitude], ["Hamburg-Altona", null]);
});

test("an answer that comes after the form was closed changes nothing", async () => {
  let release;
  net.hold = new Promise((resolve) => { release = resolve; });
  await search();
  el("close-train-overlay").dispatch("click");
  el("add-train-btn").dispatch("click");
  release();
  await settle();
  assert.deepEqual([el("train-results").innerHTML, says(), mode()], ["", "", "search"]);
});

test("editing a train keeps its link to the live status unless it is another train now", async () => {
  server.trips[0].trains = [trainRow("ICE 585", ["Hamburg Hbf", "2999-02-02T09:01"], ["München Hbf", "2999-02-02T14:41"], ["Alice"], { id: "ice", provider_trip_ids: "live id", booking_reference: "R1" })];
  await openApp();
  pressCard("edit-train", "ice");
  await settle();
  assert.deepEqual([isOpen(), mode(), el("train-from").value, el("train-date").value, el("train-time").value, el("train-arrival").value, el("train-booking").value], [true, "edit", "Hamburg Hbf", "2999-02-02", "09:01", "2999-02-02T14:41", "R1"]);
  el("train-booking").value = "R2";
  await save();
  assert.deepEqual(server.requests, ["PATCH /trips/t1/trains/ice"]);
  assert.deepEqual([sent[0].bookingReference, sent[0].providerTripIds, sent[0].departureLatitude, sent[0].passengerNames], ["R2", "live id", 53.5527, ["Alice"]]);
  pressCard("edit-train", "ice");
  await settle();
  el("train-time").value = "09:21";
  await save();
  assert.deepEqual([sent[0].departureScheduledLocal, sent[0].providerTripIds], ["2999-02-02T09:21", null]);
});
