// Which trains belong together, and who shares a pass.
import test from "node:test";
import assert from "node:assert/strict";
import { describeConnection } from "../src/connection.js";
import { toFlight } from "../src/flight.js";
import { boardingPasses } from "../src/passes.js";
import { toTrain } from "../src/train.js";
import { trainRow } from "./trains.js";

const at = (time) => `2026-06-18T${time}`;
const train = (number, [from, departs], [to, arrives], pnr = null, names = ["Anna"], more = {}) => toTrain(trainRow(number, [from, at(departs)], [to, arrives && at(arrives)], names, { booking_reference: pnr, ...more }));
const shown = (legs) => boardingPasses(legs).map(({ legs: on, passengers }) => `${on.map(({ flightNumber }) => flightNumber).join(" > ")}: ${passengers.join("+")}`);
const toMilano = (pnr) => train("EC 17", ["Zürich HB", "09:33"], ["Milano Centrale", "12:51"], pnr);
const toRoma = (pnr, departs = "13:31") => train("FR 9635", ["Milano Centrale", departs], ["Roma Termini", "20:40"], pnr);
const TOGETHER = ["EC 17 > FR 9635: Anna"];
const APART = ["EC 17: Anna", "FR 9635: Anna"];

test("trains of one booking, or of none, are a Connection", () => {
  assert.deepEqual(shown([toMilano("R1"), toRoma("R1")]), TOGETHER);
  assert.deepEqual(shown([toMilano(), toRoma()]), TOGETHER);
  assert.deepEqual(shown([toMilano("R1"), toRoma("R2")]), APART);
  assert.deepEqual(shown([toMilano("R1"), toRoma()]), APART);
});

test("a wait of 4 hours is a Layover, a longer one is a stay", () => {
  assert.deepEqual(shown([toMilano(), toRoma(null, "16:51")]), TOGETHER);
  assert.deepEqual(shown([toMilano(), toRoma(null, "16:52")]), APART);
  assert.deepEqual(shown([toMilano(), toRoma(null, "12:50")]), APART);
});

test("a change across the city is a change, to another city not", () => {
  const toParis = train("EST 9015", ["London St Pancras", "08:01"], ["Paris Nord", "11:17"]);
  assert.deepEqual(shown([toParis, train("TGV 6115", ["Paris Gare de Lyon", "12:27"], ["Marseille Saint-Charles", "15:40"])]), ["EST 9015 > TGV 6115: Anna"]);
  assert.equal(shown([toParis, train("TGV 6116", ["Lyon Part Dieu", "12:27"], ["Marseille Saint-Charles", "14:40"])]).length, 2);
});

test("the way back is not part of the way there", () => {
  assert.equal(shown([toMilano(), train("EC 20", ["Milano Centrale", "15:10"], ["Zürich HB", "18:27"])]).length, 2);
});

test("without a location, the station's name decides", () => {
  const nowhere = { arrival_latitude: null, arrival_longitude: null };
  const first = (name) => train("TER 1", ["Lyon Part Dieu", "09:00"], [name, "10:00"], null, ["Anna"], nowhere);
  const next = train("TER 2", ["Annecy", "10:30"], ["Paris Nord", "12:00"]);
  assert.equal(shown([first("annecy "), next]).length, 1);
  assert.equal(shown([first("Chambéry"), next]).length, 2);
});

test("a flight and a train never share a pass", () => {
  const flight = toFlight({ id: "f", flight_number: "LX1", pnr: "R1", passenger_names: ["Anna"], departure_airport_code: "HAM", arrival_airport_code: "ZRH", departure_scheduled_local: at("06:00"), arrival_scheduled_local: at("08:00") });
  assert.deepEqual(shown([flight, toMilano("R1")]), ["LX1: Anna", "EC 17: Anna"]);
});

test("two people on one train under two references share a pass with two bookings", () => {
  const legs = [["R1", "Anna"], ["R2", "Ben"]].map(([pnr, name]) => train("ICE 585", ["Hamburg Hbf", "09:01"], ["München Hbf", "14:41"], pnr, [name]));
  const [pass, ...others] = boardingPasses(legs);
  assert.deepEqual([others.length, pass.passengers, pass.legs[0].bookings.map(({ pnr }) => pnr)], [0, ["Anna", "Ben"], ["R1", "R2"]]);
});

test("the Layover of trains is named by its station", () => {
  const legs = [train("ICE 175", ["Hamburg Hbf", "09:34"], ["Berlin Südkreuz", "11:35"]), train("ICE 1507", ["Berlin Südkreuz", "11:43"], ["München Hbf", "15:31"])];
  assert.deepEqual(describeConnection(legs), { duration: "5h 57m", layovers: [{ duration: "8m", code: "Berlin Südkreuz", airport: "Berlin Südkreuz" }] });
});

test("people who get off one train at different stations have a pass each", () => {
  const anna = train("EST 9015", ["London St Pancras", "08:01"], ["Paris Nord", "11:17"]);
  const ben = train("EST 9015", ["London St Pancras", "08:01"], ["Lille Europe", "10:26"], null, ["Ben"]);
  const passes = boardingPasses([ben, anna]).map(({ legs: [leg], passengers }) => `${passengers}: ${leg.arrivalName}`);
  assert.deepEqual(passes.sort(), ["Anna: Paris Nord", "Ben: Lille Europe"]);
  const onward = train("ICE 1507", ["Berlin Südkreuz", "11:43"], ["Hamburg Hbf", "14:00"], null, ["Ben"]);
  const toMuenchen = train("ICE 175", ["Wien Hbf", "09:34"], ["München Hbf", "15:35"]);
  assert.deepEqual(shown([train("ICE 175", ["Wien Hbf", "09:34"], ["Berlin Südkreuz", "11:35"], null, ["Ben"]), onward, toMuenchen]).sort(), ["ICE 175 > ICE 1507: Ben", "ICE 175: Anna"]);
});

test("one train is one pass, also when a copy has no arrival time, another one, or another name for the station", () => {
  const known = ["Hamburg Hbf", "09:01"];
  const anna = train("ICE 585", known, ["München Hbf", "14:41"]);
  const ben = (to, more) => train("ICE 585", known, to, null, ["Ben"], more);
  for (const copy of [ben(["München Hbf"]), ben(["münchen hbf ", "14:43"], { arrival_latitude: null, arrival_longitude: null }), ben(["Munich Central", "14:41"], { arrival_latitude: null, arrival_longitude: null }), ben(["MUENCHEN HBF"], { arrival_latitude: 48.142, arrival_longitude: 11.556 })]) {
    for (const legs of [[anna, copy], [copy, anna]]) {
      const passes = boardingPasses(legs);
      assert.deepEqual([passes.length, [...passes[0].passengers].sort()], [1, ["Anna", "Ben"]], copy.arrivalName);
      if (!copy.arrivalLocal) assert.equal(passes[0].legs[0].arrivalTime, "14:41");
    }
  }
});

test("a copy with an unknown station and no arrival time is not taken for the same ride", () => {
  const anna = train("EST 9015", ["London St Pancras", "08:01"], ["Paris Nord", "11:17"]);
  const ben = train("EST 9015", ["London St Pancras", "08:01"], ["Lille"], null, ["Ben"], { arrival_latitude: null, arrival_longitude: null });
  assert.equal(boardingPasses([anna, ben]).length, 2);
});
