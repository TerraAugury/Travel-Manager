// Who was where at the end of a day: nights on the way, and trains.
import test from "node:test";
import assert from "node:assert/strict";
import { buildDailyCountryMap, buildMonthSummary } from "../src/insightsModules/daycountScreen.js";
import { trainRecord, trainRow } from "./trains.js";

let id = 0;
const flight = (from, departs, to, arrives) => ({ id: `f${id += 1}`, paxNames: ["Anna"], route: { flightNumber: `X${id}`, departure: { iata: from, scheduledLocal: departs }, arrival: { iata: to, scheduledLocal: arrives } } });
const train = (from, departs, to, arrives) => trainRecord(trainRow(`T${id += 1}`, [from, departs], [to, arrives], ["Anna"]));
const days = (records, trains, ...wanted) => {
  const map = buildDailyCountryMap([{ id: "t", records, trains }], "Anna");
  return wanted.map((day) => map[day.slice(0, 4)]?.[day]);
};

test("a night in the air counts for the country the flight left", () => {
  assert.deepEqual(days([flight("JFK", "2026-03-10T19:00", "CDG", "2026-03-11T08:00")], [], "2026-03-09", "2026-03-10", "2026-03-11"), ["United States", "United States", "France"]);
});

test("a train takes people to another country", () => {
  assert.deepEqual(days([], [train("Paris Nord", "2026-05-05T08:12", "London St Pancras", "2026-05-05T09:30")], "2026-05-04", "2026-05-05", "2026-05-06"), ["France", "United Kingdom", "United Kingdom"]);
});

test("a night train counts for the country it left", () => {
  assert.deepEqual(days([], [train("Wien Hbf", "2026-06-01T19:20", "Roma Termini", "2026-06-02T09:10")], "2026-06-01", "2026-06-02"), ["Austria", "Italy"]);
});

test("flights and trains count together, in the order people took them", () => {
  const out = [flight("HAM", "2026-05-01T08:00", "CDG", "2026-05-01T09:30"), flight("LHR", "2026-05-06T18:00", "HAM", "2026-05-06T20:30")];
  assert.deepEqual(days(out, [train("Paris Nord", "2026-05-03T08:12", "London St Pancras", "2026-05-03T09:30")], "2026-04-30", "2026-05-02", "2026-05-03", "2026-05-06"), ["Germany", "France", "United Kingdom", "Germany"]);
});

test("a flight into the new year leaves 31 December to the country it left", () => {
  const records = [flight("JFK", "2026-12-31T19:00", "CDG", "2027-01-01T08:00"), flight("CDG", "2027-03-01T08:00", "HAM", "2027-03-01T09:30")];
  assert.deepEqual(days(records, [], "2026-12-31", "2027-01-01", "2027-03-01"), ["United States", "France", "Germany"]);
});

test("two nights on the way are both spent before the arrival", () => {
  const records = [flight("AKL", "2026-12-30T23:00", "CDG", "2027-01-01T06:00"), flight("CDG", "2027-03-01T08:00", "HAM", "2027-03-01T09:30")];
  assert.deepEqual(days(records, [], "2026-12-30", "2026-12-31", "2027-01-01"), ["New Zealand", "New Zealand", "France"]);
});

test("without an arrival time, or landing on an earlier date, the day counts for the arrival", () => {
  assert.deepEqual(days([flight("JFK", "2026-03-10T19:00", "CDG", null)], [], "2026-03-10"), ["France"]);
  assert.deepEqual(days([flight("NRT", "2026-03-10T00:30", "LAX", "2026-03-09T17:00")], [], "2026-03-09", "2026-03-10"), ["Japan", "United States"]);
});

test("the last of several trains on a day decides", () => {
  assert.deepEqual(days([], [train("Paris Nord", "2026-05-05T06:00", "London St Pancras", "2026-05-05T07:30"), train("London St Pancras", "2026-05-05T18:00", "Paris Nord", "2026-05-05T21:20")], "2026-05-05"), ["France"]);
});

test("the months add up to a whole year", () => {
  const summary = buildMonthSummary([{ id: "t", trains: [train("Wien Hbf", "2026-06-01T19:20", "Roma Termini", "2026-06-02T09:10")] }], "Anna")[2026];
  assert.deepEqual([summary.Austria[5], summary.Italy[5], [...summary.Austria, ...summary.Italy].reduce((a, b) => a + b)], [1, 29, 365]);
});
