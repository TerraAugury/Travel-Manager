// The Today screen in the whole app: its days, Connections, refreshes and the quota in Settings.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { el, pressTab, server, settle, tabs } from "./fakeApp.js";
import { net, openApp, signedInDevice, signOut, timerTick } from "./fakeDevice.js";

const { todayDay } = await import("../src/flight.js");
const { setFlightProvider } = await import("../src/state.js");
const html = () => el("today-flights").innerHTML;
const text = (markup = html()) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const row = (id, day, [from, departs], [to, arrives], extra = {}) => ({
  id, flight_number: id, passenger_names: ["Anna"], created_at: "2026-01-01 08:00:00",
  departure_airport_code: from, departure_scheduled_local: `${todayDay(day)}T${departs}`,
  arrival_airport_code: to, arrival_scheduled_local: `${todayDay(day)}T${arrives}`, ...extra
});

// The server's answers to a refresh; the fake list lets the test press the buttons it draws.
let lookups = [];
const upFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!url.startsWith("/api/flights/lookup")) return upFetch(url, options);
  const [status, body] = lookups.shift();
  return { ok: status < 400, status, text: async () => JSON.stringify(body) };
};
async function pressRefresh(number) {
  refreshers.get(number)();
  await settle();
}
const refreshers = new Map();
el("today-flights").querySelectorAll = (selector) => (selector !== ".today-refresh-btn" ? []
  : [...html().matchAll(/data-flight-number="([^"]+)"/g)].map(([, number]) => ({
    getAttribute: (name) => ({ "data-flight-number": number, "data-flight-date": todayDay() })[name],
    addEventListener: (type, fn) => refreshers.set(number, fn)
  })));

beforeEach(async () => {
  await signedInDevice();
  setFlightProvider("aerodatabox");
  net.user = `u${Math.random()}`; // the screen remembers live statuses per User
  server.trips[0].flights = [
    row("LH1", 0, ["HAM", "06:45"], ["MUC", "08:05"], { pnr: "X7" }),
    row("LH2", 0, ["MUC", "09:55"], ["PMI", "14:20"], { pnr: "X7" }),
    row("LH3", 1, ["PMI", "10:00"], ["HAM", "13:00"]),
    row("LH4", 3, ["HAM", "10:00"], ["CDG", "11:00"])
  ];
  await openApp();
  await pressTab(tabs[1]);
});

test("Today groups today and tomorrow by day, one pass for a Connection, one status per flight", () => {
  const [, today, tomorrow] = html().split("<h3");
  assert.match(today, /Today, .*LH1, LH2/s);
  assert.equal(today.match(/<details/g).length, 1);
  assert.equal(today.match(/today-refresh-btn/g).length, 2);
  assert.match(tomorrow, /Tomorrow, .*LH3/s);
  assert.doesNotMatch(html(), /LH4|data-edit-flight|data-del-flight/);
  assert.equal(el("today-summary").textContent, "3 flights today and tomorrow");
});

test("what a closed row leaves out of a Connection stands with each flight, once", () => {
  const closed = text(html().replace(/<div class="row-details">.*?<\/details>/gs, ""));
  for (const time of ["06:45", "08:05", "09:55", "14:20"]) assert.equal(closed.split(time).length, 2, time);
  assert.match(closed, /LH1 Arrives MUC 08:05 .*LH2 Departs MUC 09:55/);
});

test("a refresh shows the status, then the cool-down, and does not ask again meanwhile", async () => {
  lookups = [[200, { status: "Delayed", revisedDepartureTime: `${todayDay()} 07:05`, gate: "A12" }]];
  await pressRefresh("LH1");
  assert.match(text(), /HAM 06:45 now 07:05 late/);
  assert.match(text(), /LH1 Delayed .*Gate A12 .*Next update possible in 15 min\./);
  assert.match(el("today-news").textContent, /^LH1\. Delayed\. Next update possible/);
  await pressRefresh("LH1"); // no answer is prepared: asking again would throw
  assert.match(text(), /LH1 Delayed/);
});

test("a failed refresh says so, keeps the button, and can be tried again", async () => {
  lookups = [[502, { error: "x" }], [200, { status: "Scheduled" }]];
  await pressRefresh("LH1");
  assert.match(text(), /Could not get the live status\. Try again\./);
  assert.match(html(), /data-flight-number="LH1"/);
  await pressRefresh("LH1");
  assert.match(text(), /LH1 On time/);
  assert.doesNotMatch(text(), /Could not/);
});

test("a status looked up for another day is not shown", async () => {
  lookups = [[200, { status: "Landed", departure_scheduled_local: `${todayDay(-7)}T06:45` }]];
  await pressRefresh("LH1");
  assert.doesNotMatch(text(), /Landed/);
});

test("Settings, not Today, tells how many lookups are left, for the source in use", async () => {
  lookups = [[200, { status: "Scheduled", rateLimitRequestsRemaining: 590, rateLimitRequestsLimit: 600 }]];
  await pressRefresh("LH1");
  assert.doesNotMatch(text(), /quota|290/);
  el("settings-btn").dispatch("click");
  assert.match(el("lookup-quota").textContent, /^AeroDataBox allows about 290 more lookups/);
  el("flight-provider-select").value = "flightera";
  el("flight-provider-select").dispatch("change");
  assert.match(el("lookup-quota").textContent, /^Refresh a flight's status .* Flightera/);
});

test("nothing is drawn after signing out", async () => {
  await signOut();
  await timerTick(); // the minutes of the cool-down count down
  assert.equal(html(), "");
});

test("the total time of a Connection across timezones is the same as on Trips", async () => {
  const zones = (from, to) => ({ pnr: "US", departure_timezone: from, arrival_timezone: to });
  server.trips[0].flights = [
    row("UA1", 0, ["FRA", "10:00"], ["JFK", "12:30"], zones("Europe/Berlin", "America/New_York")),
    row("UA2", 0, ["JFK", "15:00"], ["SFO", "18:30"], zones("America/New_York", "America/Los_Angeles"))
  ];
  server.today = server.trips[0].flights.map((flight) => ({ ...flight, departure_timezone: undefined, arrival_timezone: undefined })); // as the endpoint answers
  await openApp();
  await pressTab(tabs[1]);
  server.today = null;
  assert.match(text(), /1 stop JFK 17h 30m/);
});

test("an overnight flight that left yesterday is looked up for the day it left", async () => {
  server.trips[0].flights = [{ ...row("LH9", 0, ["JFK", "22:00"], ["FRA", "06:00"]), departure_scheduled_local: `${todayDay(-1)}T22:00` }];
  await openApp();
  await pressTab(tabs[1]);
  assert.match(html(), new RegExp(`data-flight-number="LH9" data-flight-date="${todayDay(-1)}"`));
});

test("a status for another day is not announced either", async () => {
  lookups = [[200, { status: "Landed", departure_scheduled_local: `${todayDay(-7)}T06:45` }]];
  await pressRefresh("LH1");
  assert.doesNotMatch(el("today-news").textContent, /Landed/);
});

test("the countdown changes only the notes, so the focus stays where it is", async () => {
  const note = { textContent: "old" };
  const find = el("today-flights").querySelectorAll;
  lookups = [[200, { status: "Scheduled" }]];
  await pressRefresh("LH1");
  const before = html();
  let draws = 0;
  Object.defineProperty(el("today-flights"), "innerHTML", { configurable: true, get: () => before, set: () => { draws += 1; } });
  el("today-flights").querySelectorAll = () => [{ getAttribute: () => "LH1", setAttribute() {}, removeAttribute() {}, nextElementSibling: note }];
  await timerTick();
  el("today-flights").querySelectorAll = find;
  Object.defineProperty(el("today-flights"), "innerHTML", { configurable: true, writable: true, value: before });
  assert.equal(draws, 0);
  assert.match(note.textContent, /Next update possible in 15 min\./);
});

test("a status stored for LH1 also shows for a flight saved as LH 1", async () => {
  server.trips[0].flights = [row("LH 1", 0, ["HAM", "06:45"], ["MUC", "08:05"])];
  await openApp();
  await pressTab(tabs[1]);
  lookups = [[200, { status: "Delayed" }]];
  await pressRefresh("LH 1");
  assert.match(el("today-news").textContent, /^LH1\. Delayed/); // the server's way of writing it
  assert.match(text(), /LH 1 .*Delayed/);
});

test("two people who part after one flight have two passes, each with that flight's status", async () => {
  server.trips[0].flights = [
    row("LH1", 0, ["HAM", "06:45"], ["MUC", "08:05"], { pnr: "X7", passenger_names: ["Anna", "Ben"] }),
    row("LH2", 0, ["MUC", "09:55"], ["PMI", "14:20"], { pnr: "X7" }),
    row("LH5", 0, ["MUC", "10:55"], ["CDG", "12:20"], { pnr: "X7", passenger_names: ["Ben"] })
  ];
  await openApp();
  await pressTab(tabs[1]);
  assert.equal(html().match(/<details/g).length, 2);
  assert.equal(el("today-summary").textContent, "3 flights today and tomorrow");
  const ids = [...html().matchAll(/id="(refresh-[^"]+)"/g)].map(([, id]) => id);
  assert.equal(ids.length, 4);
  assert.equal(new Set(ids).size, 4);
});
