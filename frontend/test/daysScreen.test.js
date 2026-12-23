// Days, through the whole app: what a User reads after choosing a Passenger.
import test from "node:test";
import assert from "node:assert/strict";
import { el } from "./fakeApp.js";
import { choose, flight, openWith, pressYear, resize, years } from "./fakeInsights.js";
import { passengerChip } from "../src/people.js";

const results = () => el("daycount-results").innerHTML;
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const countries = () => [...results().matchAll(/<h3[^>]*>([^<]+)<\/h3>\s*<p[^>]*>([^<]+)</g)].map(([, name, days]) => `${name}, ${days}`);
const months = (country) => new RegExp(`aria-label="${country}, days per month">(.*?)</table>`).exec(results())[1];

await openWith(
  flight("1", "2025-02-02", "HAM", "PMI", "Alice"), flight("2", "2025-07-05", "PMI", "HAM", "Alice"), flight("3", "2024-05-01", "PMI", "HAM", "Alice"),
  flight("4", "2025-01-11", "FRA", "CDG", "Ben"), flight("5", "2025-01-21", "CDG", "JFK", "Ben")
);

test("before a Passenger is chosen, one line says to choose one", () => {
  assert.equal(el("daycount-empty").textContent, "Choose a passenger to see their days in each country.");
  assert.equal(results(), "");
  assert.equal(el("daycount-view-toggle").classList.contains("hidden"), true);
});

test("each country says how many of 183 days, most days first, and says in words when it is over", () => {
  choose("daycount-passenger", "Alice");
  assert.deepEqual(countries(), ["Germany, 212 of 183 days, 29 over", "Spain, 153 of 183 days"]);
  assert.match(results(), /A full bar is 183 days, half a year\./);
  assert.match(results(), /class="daycount-bar over" aria-hidden="true"><span style="width:100%"/);
  assert.match(results(), /class="daycount-bar" aria-hidden="true"><span style="width:84%"/);
  assert.equal(el("daycount-empty").classList.contains("hidden"), true);
});

test("countries with the same number of days are in order of name", () => {
  choose("daycount-passenger", "Ben");
  assert.deepEqual(countries(), ["United States, 345 of 183 days, 162 over", "France, 10 of 183 days", "Germany, 10 of 183 days"]);
});

test("each country has one row of 12 months, and a month without days is empty but not silent", () => {
  choose("daycount-passenger", "Alice");
  const row = months("Spain");
  assert.equal([...row.matchAll(/<th scope="col" aria-label="(\w+)">/g)].map((match) => match[1]).join(" "), "January February March April May June July August September October November December");
  assert.equal(text(row.split("</tr>")[1]), "27 31 30 31 30 4");
  assert.equal(row.match(/<td aria-label="0"><\/td>/g).length, 6);
  assert.doesNotMatch(results(), /<button/);
});

test("the Passenger's name is shown in their own colour, in both views", () => {
  assert.ok(results().includes(passengerChip("Alice")));
  el("daycount-view-toggle").dispatch("click");
  assert.ok(results().includes(passengerChip("Alice")));
  el("daycount-view-toggle").dispatch("click");
});

test("the years are newest first, the selected one is pressed and scrolled into view", () => {
  const list = el("daycount-year-list");
  Object.assign(list, { scrollLeft: 0, querySelector: () => ({ offsetLeft: 500, offsetWidth: 60, focus() {} }) });
  assert.equal(years("daycount"), "[2025] 2024");
  pressYear("daycount", 2024);
  assert.equal(years("daycount"), "2025 [2024]");
  assert.deepEqual(countries(), ["Germany, 245 of 183 days, 62 over", "Spain, 121 of 183 days"]);
  list.scrollLeft = 0;
  resize(list, 300); // the screen is opened, or the phone turned
  assert.equal(list.scrollLeft, 380);
  pressYear("daycount", 2025);
});

test("each calendar day says its date and country, and where a travel day started", () => {
  el("daycount-view-toggle").dispatch("click");
  assert.equal(el("daycount-view-toggle").textContent, "List view");
  assert.match(results(), /aria-label="Saturday,? 1 February: Germany"/);
  assert.match(results(), /class="daycount-cal-day has-data split"[^>]*aria-label="Sunday,? 2 February: Spain, from Germany"/);
  assert.match(results(), /class="daycount-cal-day has-data"[^>]*aria-label="Monday,? 3 February: Spain"/);
  assert.equal(results().match(/role="img"/g).length, 365);
  assert.equal(results().match(/<h3/g).length, 12);
  assert.match(results(), /A split colour is a travel day\./);
  el("daycount-view-toggle").dispatch("click");
});

test("without any Passenger, one line says to add a flight or train", async () => {
  await openWith();
  assert.equal(el("daycount-empty").textContent, "Add a flight or train with a passenger on the Trips tab to see days by country.");
  assert.equal(el("daycount-empty").classList.contains("hidden"), false);
  assert.equal(results(), "");
});
