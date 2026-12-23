// From the saved flights to one pass per route that people fly together.
import test from "node:test";
import assert from "node:assert/strict";
import { toFlight } from "../src/flight.js";
import { boardingPasses } from "../src/passes.js";

const leg = (id, number, pnr, [from, departs], [to, arrives], passengers) => toFlight({
  id, flight_number: number, pnr, passenger_names: passengers, departure_airport_code: from, arrival_airport_code: to,
  departure_scheduled_local: `2026-06-18T${departs}`, arrival_scheduled_local: arrives && `2026-06-18T${arrives}`
});
const shown = (flights) => boardingPasses(flights).map(({ legs, passengers }) => `${legs.map(({ flightNumber }) => flightNumber).join(" > ")}: ${passengers.join("+")}`);
const [PMI, ZRH] = [["PMI", "14:20"], ["ZRH", "16:35"]];
const TO_CDG = [["ZRH", "17:15"], ["CDG", "19:20"]];
const TO_HAM = [["ZRH", "18:00"], ["HAM", "19:40"]];

for (const [name, codes] of [["two PNRs", ["DDD", "OOO"]], ["one PNR", ["ONE", "ONE"]]]) {
  test(`people who fly on to different airports have a pass each, under ${name}`, () => {
    const flights = [
      leg("d1", "LX 794", codes[0], PMI, ZRH, ["Anna"]), leg("d2", "LX 367", codes[0], ...TO_CDG, ["Anna"]),
      leg("o1", "LX794", codes[1], PMI, ZRH, ["Ben"]), leg("o2", "LX 257", codes[1], ...TO_HAM, ["Ben"])
    ];
    assert.deepEqual(shown(flights).map((pass) => pass.replace("LX794", "LX 794")), ["LX 794 > LX 367: Anna", "LX 794 > LX 257: Ben"]);
    const [{ legs: [first, second] }] = boardingPasses(flights);
    assert.deepEqual([first.bookings.map(({ id }) => id), first.others, second.others], [["d1"], ["Ben"], []]);
  });
}

test("people on exactly the same flights share one pass, whatever their PNRs", () => {
  for (const pnr of ["AAA", "BBB"]) {
    const flights = [["Anna", "AAA"], ["Ben", pnr]].flatMap(([name, code]) => [leg(`${name}1`, "LX 794", code, PMI, ZRH, [name]), leg(`${name}2`, "LX 367", code, ...TO_CDG, [name])]);
    assert.deepEqual(shown(flights), ["LX 794 > LX 367: Anna+Ben"]);
  }
});

test("someone who flies only the first flight of a Connection has a pass for that one", () => {
  const flights = [leg("1", "LX 794", "X", PMI, ZRH, ["Anna", "Ben"]), leg("2", "LX 367", "X", ...TO_CDG, ["Anna"])];
  assert.deepEqual(shown(flights).sort(), ["LX 794 > LX 367: Anna", "LX 794: Ben"]);
});

test("no saved flight is ever left out, also without Passengers or a number", () => {
  const flights = [
    leg("1", "LX 794", "X", PMI, ZRH, ["Anna"]), leg("2", "LX 367", "X", ...TO_CDG, ["Anna"]),
    leg("3", "LX 794", "", PMI, ZRH, []), leg("4", "", "", PMI, ZRH, ["Ben"]), leg("5", "", "", PMI, ZRH, ["Ben"]), leg("6", "LX 794", "Y", PMI, ZRH, ["Anna"])
  ];
  const listed = new Set(boardingPasses(flights).flatMap(({ legs }) => legs.flatMap(({ bookings }) => bookings.map(({ id }) => id))));
  assert.deepEqual([...listed].sort(), ["1", "2", "3", "4", "5", "6"]);
});

test("the same number on another day or route is another flight", () => {
  const first = leg("a", "LX 794", "", PMI, ZRH, ["Anna"]);
  assert.equal(shown([first, leg("b", "LX 794", "", PMI, ["GRZ", "16:35"], ["Ben"])]).length, 2);
  assert.equal(shown([first, { ...first, id: "c", day: "2026-06-19", passengers: ["Ben"] }]).length, 2);
});
