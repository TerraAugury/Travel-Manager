// The Trips screen for one Passenger: what it lists and counts, and when it goes back to everyone.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { answerYes, el, server, settle } from "./fakeApp.js";
import { openApp, signedInDevice } from "./fakeDevice.js";

const { getState, setUser } = await import("../src/state.js");
const hotel = (id, hotel_name, passenger_names) => ({ id, hotel_name, passenger_names, check_in_date: "2999-02-01", check_out_date: "2999-02-02" });
const list = () => el("trip-events-list").innerHTML;
const summary = () => el("trip-events-summary").textContent;
const names = () => [...el("trip-passengers").innerHTML.matchAll(/data-passenger="([^"]*)" aria-pressed="(\w+)"/g)].map(([, name, on]) => (on === "true" ? `[${name}]` : name));
function choose(name) {
  const button = new Element();
  button.attributes = { "data-passenger": "found" }; // the fake closest() needs a value; the name is in the dataset
  button.dataset = { passenger: name };
  el("trip-passengers").onclick({ target: button });
}

beforeEach(async () => {
  await signedInDevice();
  const [trip] = server.trips;
  const [flight] = trip.flights;
  trip.flights = [{ ...flight, passenger_names: ["Alice", "Ben"] }, { ...flight, id: "bens", flight_number: "LH2", passenger_names: ["Ben"] }];
  trip.hotels = [hotel("h1", "Alpina", ["Alice"]), hotel("h2", "Bellevue", ["Ben"]), hotel("h3", "Central", [])];
  await openApp();
});

test("a Passenger sees only their own flights and hotels, and the heading counts those", () => {
  assert.deepEqual(names(), ["[]", "Ben", "Alice"]);
  assert.equal(summary(), "2 flights, 3 hotels");
  assert.doesNotMatch(list(), /Not shown/);
  choose("Alice");
  assert.deepEqual(names(), ["", "Ben", "[Alice]"]);
  assert.equal(summary(), "1 flight, 1 hotel");
  assert.match(list(), /LH1[^]*Alpina/);
  assert.doesNotMatch(list(), /LH2|Bellevue|Central/);
  choose("");
  assert.equal(summary(), "2 flights, 3 hotels");
});

test("a pass that others are on too stays whole, and what has no Passenger is mentioned", () => {
  choose("Alice");
  assert.match(list(), /passenger-chip">Alice<[^]*passenger-chip">Ben</);
  assert.match(list(), /Not shown: 1 hotel without passengers\./);
});

test("a Trip with one Passenger has no filter, and the choice does not hide anything there", async () => {
  server.trips.push({ id: "t2", name: "Rome", start_date: "2999-03-01", end_date: "2999-03-02", flights: [{ ...server.trips[0].flights[0], id: "solo", flight_number: "AZ9", passenger_names: ["Alice"] }], hotels: [hotel("h4", "Roma", [])] });
  await openApp();
  choose("Alice");
  el("trip-select").value = "t2";
  el("trip-select").dispatch("change");
  await settle();
  assert.equal(el("trip-passengers").innerHTML, "");
  assert.match(list(), /AZ9[^]*Roma/);
});

async function addFlight(number, names) {
  el("add-flight-btn").dispatch("click");
  el("flight-overlay-title").textContent = "Add flight";
  for (const [id, value] of Object.entries({ "flight-number": number, "flight-dep-time": "2999-02-03T10:00" })) el(id).value = value;
  el("flight-passenger-list").querySelectorAll = () => names.map((value) => ({ value, checked: true }));
  el("flight-form").dispatch("submit");
  await settle(80);
  delete el("flight-passenger-list").querySelectorAll;
}

test("saving something the chosen Passenger is not on shows everyone again", async () => {
  choose("Alice");
  await addFlight("LH3", ["Alice"]);
  assert.match(list(), /LH3/);
  assert.equal(names().includes("[Alice]"), true);
  await addFlight("LH4", ["Ben"]);
  assert.match(list(), /LH4/);
  assert.equal(names()[0], "[]");
});

test("a choice the Trip has no use for is forgotten, and does not hide who joins that Trip later", async () => {
  server.trips.push({ id: "t2", name: "Rome", start_date: "2999-03-01", end_date: "2999-03-02", flights: [{ ...server.trips[0].flights[0], id: "solo", passenger_names: ["Alice"] }] });
  await openApp();
  choose("Alice");
  el("trip-select").value = "t2";
  el("trip-select").dispatch("change");
  await settle();
  await addFlight("AZ9", ["Ben"]);
  assert.match(list(), /AZ9/);
  assert.equal(names()[0], "[]");
});

test("the choice stays for another Trip that the Passenger is on with others", async () => {
  server.trips.push({ ...server.trips[0], id: "t2", name: "Rome" });
  await openApp();
  choose("Alice");
  el("trip-select").value = "t2";
  el("trip-select").dispatch("change");
  await settle();
  assert.equal(summary(), "1 flight, 1 hotel");
  assert.equal(names().includes("[Alice]"), true);
});

test("a merged Trip shows everyone, with all that has moved into it", async () => {
  server.trips.push({ id: "t2", name: "Rome", start_date: "2999-03-01", end_date: "2999-03-02", flights: [{ ...server.trips[0].flights[1], id: "rome", flight_number: "AZ9" }] });
  await openApp();
  choose("Alice");
  el("trip-merge-btn").dispatch("click");
  el("merge-source").value = "t2";
  el("merge-form").dispatch("submit");
  await settle();
  await answerYes();
  assert.match(list(), /AZ9/);
  assert.equal(names()[0], "[]");
});

test("the next User does not inherit the choice, but a refresh of the same User keeps it", () => {
  const { user } = getState();
  choose("Alice");
  setUser({ ...user });
  assert.equal(getState().tripPassenger, "Alice");
  setUser(null);
  assert.equal(getState().tripPassenger, "");
});

test("a redraw leaves the focus on the name that had it", () => {
  const row = el("trip-passengers");
  const pills = ["Ben", "Alice"].map((passenger) => Object.assign(new Element(), { dataset: { passenger } }));
  Object.assign(row, { contains: (element) => pills.includes(element), querySelectorAll: () => pills, querySelector: () => pills[1] });
  pills[0].focus();
  choose("Alice");
  assert.equal(document.activeElement, pills[0]);
  delete row.contains;
  delete row.querySelectorAll;
  delete row.querySelector;
});
