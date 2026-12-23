// The Map, through the whole app, on the fake map library of fakeInsights.js.
import test from "node:test";
import assert from "node:assert/strict";
import { el, pressEscape, pressTab, tabs } from "./fakeApp.js";
import { signOut } from "./fakeDevice.js";
import { badgeTexts, choose, flight, map, openWith, pressYear, resize, years } from "./fakeInsights.js";
import { personColour } from "../src/people.js";

const [trips, , , mapTab] = tabs;
const full = () => document.body.classList.contains("map-fullscreen");
const open = () => { el("map-fullscreen-btn").dispatch("click"); assert.equal(full(), true); };
const routes = () => map.lines.filter((line) => line.popup);

await openWith(
  flight("1", "2025-02-02", "HAM", "LHR", "Alice"), flight("2", "2025-02-05", "LHR", "HAM", "Alice"),
  flight("3", "2025-03-02", "FRA", "EWR", "Ben"), flight("4", "2024-03-02", "FRA", "EWR", "Ben")
);
await pressTab(mapTab);
resize(el("map-canvas"), 300);

test("the years are newest first and the selected one is pressed, as on Days", () => {
  assert.equal(years("map"), "[2025] 2024");
  assert.equal(routes().length, 2);
  pressYear("map", 2024);
  assert.equal(years("map"), "2025 [2024]");
  assert.equal(routes().length, 1);
  pressYear("map", 2025);
});

test("a badge names the airports that were flown, also in a city with several", () => {
  assert.deepEqual(badgeTexts().sort(), ["1 FRA→EWR", "1 HAM→LHR", "1 LHR→HAM"]);
});

test("one route is '1 route'", () => {
  map.zoom = 2;
  choose("map-passenger", "Alice");
  assert.deepEqual(badgeTexts(), ["2 1 route"]);
  assert.match(map.badges.at(0).popup, /<b>1<\/b> route in this area/);
  map.zoom = 6;
});

test("routes have the Passenger's colour when one is selected, and their own when all are shown", () => {
  choose("map-passenger", "Ben");
  assert.deepEqual(routes().map((line) => line.style.stroke), [personColour("Ben")]);
  assert.equal(map.lines.length, 2); // the dark line under it keeps it readable on a light map
  choose("map-passenger", "__all__");
  assert.deepEqual(routes().map((line) => line.style.stroke), [undefined, undefined]);
  assert.equal(new Set(routes().map((line) => line.options.color)).size, 2);
});

test("full screen names its way out, refits the routes when its size changes, and closes with the button", () => {
  open();
  assert.equal(el("map-fullscreen-btn").textContent, "Exit full screen");
  const before = map.fits;
  resize(el("map-canvas"), 390);
  assert.equal(map.fits, before + 1);
  el("map-fullscreen-btn").dispatch("click");
  assert.equal(full(), false);
  assert.equal(el("map-fullscreen-btn").textContent, "Full screen");
});

test("Escape closes full screen", async () => {
  open();
  await pressEscape();
  assert.equal(full(), false);
});

test("another tab closes full screen, also after coming back", async () => {
  open();
  await pressTab(trips);
  assert.equal(full(), false);
  await pressTab(mapTab);
  assert.equal(full(), false);
});

test("a hidden map is not fitted, and is once it is shown", () => {
  resize(el("map-canvas"), 0);
  const before = map.fits;
  choose("map-passenger", "Alice");
  assert.equal(map.fits, before);
  resize(el("map-canvas"), 300);
  assert.equal(map.fits, before + 1);
});

test("a Passenger without a planned flight is told how to see the others", () => {
  el("map-next-flight-btn").dispatch("click");
  assert.equal(el("map-empty").textContent, "Alice has no planned departure. Press All departures to see earlier ones.");
  assert.equal(el("map-next-flight-btn").textContent, "All departures");
  el("map-next-flight-btn").dispatch("click");
  assert.equal(el("map-frame").classList.contains("hidden"), false);
});

test("signing out closes full screen", async () => {
  open();
  await signOut();
  assert.equal(full(), false);
  assert.equal(el("map-empty").textContent, "Add a flight or train on the Trips tab to see it on the map.");
});
