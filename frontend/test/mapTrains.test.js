// Trains on the Map, through the whole app, on the fake map library of fakeInsights.js.
import test from "node:test";
import assert from "node:assert/strict";
import { el, pressTab, server, tabs } from "./fakeApp.js";
import { openApp } from "./fakeDevice.js";
import { badgeTexts, choose, flight, map, openWith } from "./fakeInsights.js";
import { trainRow } from "./trains.js";
import { buildCityIndexFromAirportCoords } from "../src/insightsModules/mapGeo.js";
import { placeOf } from "../src/insightsModules/mapPlaces.js";
import { toTrain } from "../src/train.js";

const YEAR = new Date().getFullYear();
const ice = (names = ["Alice"], day = `${YEAR}-02-03`, more = {}) => trainRow("ICE 585", ["Hamburg Hbf", `${day}T09:01`], ["München Hbf", `${day}T14:41`], names, more);
const nowhere = { arrival_station_name: "Bourg-Saint-Maurice", arrival_latitude: null, arrival_longitude: null };
const routes = () => map.lines.filter((line) => line.popup);
async function show(flights, trains) {
  server.trips = [{ id: "t1", name: "Trip", start_date: null, end_date: null, flights, trains }];
  for (const id of ["map-next-flight-btn", "map-passenger", "map-route"]) el(id).listeners = {}; // of the app before
  await openApp();
  await pressTab(tabs[3]);
}

await openWith(flight("0", `${YEAR}-01-01`, "HAM", "LHR", "Alice"));
map.zoom = 6;

test("a train is a dashed line between its stations, a flight a solid one", async () => {
  await show([flight("1", `${YEAR}-02-02`, "HAM", "LHR", "Alice")], [ice()]);
  const byKind = Object.fromEntries(routes().map((line) => [/ICE/.test(line.popup) ? "train" : "flight", line]));
  assert.ok(byKind.train.options.dashArray);
  assert.equal(byKind.flight.options.dashArray, undefined);
  assert.match(byKind.train.popup, /Hamburg Hbf &rarr; München Hbf<.*>1 train</);
  assert.match(byKind.flight.popup, />1 flight</);
  assert.deepEqual(badgeTexts().sort(), ["1 HAM→LHR", "1 by train"]);
  assert.match(el("map-route").innerHTML, /Hamburg Hbf ↔ München Hbf/);
});

test("the next departure is the first one, train or flight", async () => {
  await show([flight("1", "2999-03-02", "HAM", "LHR", "Alice")], [ice(["Alice"], "2999-02-03")]);
  choose("map-passenger", "Alice");
  assert.equal(el("map-next-flight-btn").textContent, "Next departure");
  el("map-next-flight-btn").dispatch("click");
  assert.equal(el("map-next-flight-btn").textContent, "All departures");
  assert.equal(routes().length, 1);
  assert.match(routes()[0].popup, /ICE 585/);
});

test("a station that is not on the map is named, also when there is nothing else to show", async () => {
  await show([flight("1", `${YEAR}-02-02`, "HAM", "LHR", "Alice")], [ice(["Alice"], undefined, nowhere)]);
  assert.match(el("map-warning").textContent, /Showing 1 of 2 .*Missing location for: Bourg-Saint-Maurice\./);
  await show([], [ice(["Alice"], undefined, nowhere)]);
  assert.match(el("map-empty").textContent, /Missing location for: Bourg-Saint-Maurice\./);
  assert.equal(el("map-frame").classList.contains("hidden"), true);
});

test("a station with the name of an airport city stays a place of its own", () => {
  const cities = buildCityIndexFromAirportCoords();
  const train = toTrain(trainRow("TER 1", ["London", "2026-01-01T09:00"], ["Paris Nord", "2026-01-01T10:00"], [], { departure_latitude: 51.5, departure_longitude: -0.1 }));
  assert.ok(cities.has("London"));
  assert.deepEqual([placeOf(train, "departure", cities).key, placeOf(train, "departure", cities).city, placeOf(train, "arrival", cities).key], ["London station", "London", "Paris Nord"]);
});

test("without any flight or train, the map says what to add", async () => {
  await show([], []);
  assert.equal(el("map-empty").textContent, "Add a flight or train on the Trips tab to see it on the map.");
});
