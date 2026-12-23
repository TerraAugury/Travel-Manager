// Nights away from home, and which of them have a hotel.
import test from "node:test";
import assert from "node:assert/strict";
import { toFlight } from "../src/flight.js";
import { toTrain } from "../src/train.js";
import { missingReturns, staysOf } from "../src/tripNights.js";
import { trainRow } from "./trains.js";

const at = (moment) => (moment?.includes("T") ? moment : moment && `${moment}T11:00`);
const fly = (from, to, departs, arrives = departs, who = ["Anna"]) => toFlight({ id: `${from}${departs}`, flight_number: "LX 1", passenger_names: who, departure_airport_code: from, arrival_airport_code: to, departure_scheduled_local: at(departs), arrival_scheduled_local: arrives && at(arrives) });
const ride = (from, to, day) => toTrain(trainRow("IC 1", [from, `${day}T09:00`], [to, `${day}T10:00`], ["Anna"], Object.fromEntries(["departure", "arrival"].flatMap((side) => ["latitude", "longitude"].map((part) => [`${side}_${part}`, null])))));
const hotel = (from, to) => ({ hotel_name: "Alpina", check_in_date: from, check_out_date: to });
// "13 to 16: HHH", with H for a hotel, W for a night on the way, and - for none
const shown = (legs, hotels = []) => staysOf(legs, hotels).map(({ from, to, nights }) => `${from.slice(8)} to ${to.slice(8)}: ${nights.map((kind) => ({ hotel: "H", way: "W", none: "-" })[kind]).join("")}`);

test("nights without a hotel show, those with one too", () => {
  const legs = [fly("FRA", "ZRH", "2027-02-13"), fly("ZRH", "FRA", "2027-02-20")];
  assert.deepEqual(shown(legs, [hotel("2027-02-13", "2027-02-16"), hotel("2027-02-18", "2027-02-20")]), ["13 to 20: HHH--HH"]);
});

test("time at home between two journeys of one Trip does not count", () => {
  const legs = [fly("FRA", "ZRH", "2027-02-01"), fly("ZRH", "FRA", "2027-02-03"), fly("FRA", "BCN", "2027-02-10"), fly("BCN", "FRA", "2027-02-11")];
  assert.deepEqual(shown(legs), ["01 to 03: --", "10 to 11: -"]);
});

test("home is a place, not an airport: people also come back by train", () => {
  const home = trainRow("ICE 1", ["Zürich HB", "2027-02-04T09:00"], ["Frankfurt Hbf", "2027-02-04T13:00"], ["Anna"], { departure_latitude: 47.378, departure_longitude: 8.54, arrival_latitude: 50.107, arrival_longitude: 8.663 });
  assert.deepEqual(shown([fly("FRA", "ZRH", "2027-02-01"), toTrain(home), fly("FRA", "BCN", "2027-02-20"), fly("BCN", "FRA", "2027-02-21")]), ["01 to 04: ---", "20 to 21: -"]);
});

test("a night in the air needs no hotel", () => {
  assert.deepEqual(shown([fly("FRA", "JFK", "2027-03-01"), fly("JFK", "FRA", "2027-03-03", "2027-03-04")], [hotel("2027-03-01", "2027-03-03")]), ["01 to 04: HHW"]);
});

test("without a way back the nights go on to the last thing in the Trip, and hotels alone count", () => {
  assert.deepEqual(shown([fly("FRA", "PMI", "2027-07-03")], [hotel("2027-07-03", "2027-07-05"), hotel("2027-07-07", "2027-07-08")]), ["03 to 08: HH--H"]);
  assert.deepEqual(shown([], [hotel("2027-07-03", "2027-07-05")]), ["03 to 05: HH"]);
  assert.deepEqual(shown([fly("FRA", "ZRH", "2027-02-01"), fly("ZRH", "FRA", "2027-02-01")]), []);
});

test("someone who stays longer is still away when the others are home", () => {
  const legs = [fly("FRA", "ZRH", "2027-02-01", "2027-02-01", ["Anna", "Ben"]), fly("ZRH", "FRA", "2027-02-02", "2027-02-02", ["Ben"]), fly("ZRH", "FRA", "2027-02-04")];
  assert.deepEqual(shown(legs), ["01 to 04: ---"]);
});

// Nothing says where they were: the panel must not guess.
const trip = (from, to, day, back) => [fly(from, to, day), fly(to, from, back)];
for (const [what, legs] of [
  ["a home airport the app does not know", [...trip("BRE", "ZRH", "2027-03-01", "2027-03-02"), ...trip("BRE", "ZRH", "2027-03-10", "2027-03-11")]],
  ["a way home that was not saved", [fly("ZRH", "NCE", "2027-03-01"), ...trip("ZRH", "BCN", "2027-03-10", "2027-03-11")]],
  ["a way back to another city", [fly("ZRH", "BCN", "2027-03-01"), fly("BCN", "GVA", "2027-03-02"), ...trip("ZRH", "BCN", "2027-03-10", "2027-03-11")]],
  ["a journey that ends at the airport of a change", [fly("GVA", "ZRH", "2027-03-01T08:00", "2027-03-01T09:00"), fly("ZRH", "NCE", "2027-03-01T10:00", "2027-03-01T11:00"), fly("NCE", "ZRH", "2027-03-02"), ...trip("GVA", "BCN", "2027-03-10", "2027-03-11")]],
  ["trains typed by hand", [ride("Zug", "Chur", "2027-03-01"), ride("Chur", "Zug", "2027-03-02"), ride("Zug", "Chur", "2027-03-10"), ride("Chur", "Zug", "2027-03-11")]],
  ["a way home saved without Passengers", [fly("ZRH", "BCN", "2027-03-01"), fly("BCN", "ZRH", "2027-03-02", "2027-03-02", []), ...trip("ZRH", "BCN", "2027-03-10", "2027-03-11")]],
  ["flights without airports", [...trip("", "", "2027-03-01", "2027-03-02"), ...trip("", "", "2027-03-10", "2027-03-11")]]
]) {
  test(`${what} does not turn days at home into nights without a hotel`, () => {
    const claimed = staysOf(legs, []).flatMap(({ from, nights }) => nights.map((kind, i) => [new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10), kind]));
    assert.deepEqual(claimed.filter(([day, kind]) => kind === "none" && day > "2027-03-02" && day < "2027-03-10"), []);
  });
}

test("weeks without any hotel are more likely at home, or with friends", () => {
  assert.deepEqual(shown([fly("PMI", "ZRH", "2027-03-01"), ...trip("ZRH", "BCN", "2027-06-01", "2027-06-02")]), ["01 to 02: -"]);
  assert.deepEqual(shown(trip("FRA", "ZRH", "2027-03-01", "2027-03-15")), ["01 to 15: --------------"]);
  assert.deepEqual(shown(trip("FRA", "ZRH", "2027-03-01", "2027-03-16")), []);
});

test("a journey on by land is still a journey", () => {
  assert.deepEqual(shown([fly("FRA", "BCN", "2027-03-01"), fly("MAD", "FRA", "2027-03-03")]), ["01 to 03: --"]);
});

test("nobody needs a hotel before a departure in the small hours", () => {
  assert.deepEqual(shown([fly("ZRH", "DXB", "2027-03-01T14:00", "2027-03-01T23:30"), fly("DXB", "SYD", "2027-03-02T02:30", "2027-03-02T22:00")], [hotel("2027-03-02", "2027-03-04")]), ["01 to 04: WHH"]);
  assert.deepEqual(shown([fly("ZRH", "BKK", "2027-03-01", "2027-03-02"), fly("BKK", "ZRH", "2027-03-05T00:40", "2027-03-05T06:00")], [hotel("2027-03-02", "2027-03-04")]), ["01 to 05: WHHW"]);
  assert.deepEqual(shown([fly("ZRH", "IST", "2027-03-01T19:00", "2027-03-01T22:00"), fly("IST", "NRT", "2027-03-02T07:00", "2027-03-03T01:00")], [hotel("2027-03-03", "2027-03-04")]), ["01 to 04: -WH"]);
});

test("an overnight flight without an arrival time is no night without a hotel", () => {
  assert.deepEqual(shown([fly("ZRH", "NRT", "2027-03-01", null), fly("NRT", "ZRH", "2027-03-04", null)], [hotel("2027-03-02", "2027-03-04")]), ["01 to 04: WHH"]);
});

test("one person in the air does not hide that the other has no hotel", () => {
  const legs = [fly("ZRH", "JFK", "2027-03-01"), fly("ZRH", "JFK", "2027-03-02", "2027-03-03", ["Ben"]), fly("JFK", "ZRH", "2027-03-05", "2027-03-05", ["Anna", "Ben"])];
  assert.deepEqual(shown(legs, [hotel("2027-03-01", "2027-03-02"), hotel("2027-03-03", "2027-03-05")]), ["01 to 05: H-HH"]);
});

test("a mistyped year does not fill the page", () => {
  assert.deepEqual(shown([], [hotel("0026-12-20", "2027-03-02"), hotel("2027-03-01", "9999-03-02")]), []);
});

test("whoever joins on the way, and leaves for their own home, is not left without a hotel", () => {
  const anna = [fly("ZRH", "JFK", "2027-03-01"), fly("JFK", "ZRH", "2027-03-06T20:00", "2027-03-07T09:00")];
  for (const home of ["BOS", "ZRH"]) {
    const ben = fly("JFK", home, "2027-03-04", "2027-03-04", ["Ben"]);
    assert.deepEqual(shown([...anna, ben], [hotel("2027-03-01", "2027-03-06")]), ["01 to 07: HHHHHW"], home);
    assert.deepEqual(shown([...anna, ben], [hotel("2027-03-01", "2027-03-05")]), ["01 to 07: HHHH-W"], `${home}, and Anna has none for a night`);
  }
});

for (const [what, first] of [
  ["only the way home was saved", [fly("PMI", "ZRH", "2027-03-05")]],
  ["they came back to another airport and left from there", [fly("GVA", "BCN", "2027-03-05T08:00", "2027-03-05T09:00"), fly("BCN", "ZRH", "2027-03-05T18:00", "2027-03-05T20:00")]]
]) {
  test(`the week at home after ${what} is not without a hotel`, () => {
    assert.deepEqual(shown([...first, ...trip("ZRH", "LHR", "2027-03-12", "2027-03-14")], [hotel("2027-03-12", "2027-03-14")]), ["12 to 14: HH"]);
  });
}

test("a way home the app cannot place claims nothing", () => {
  assert.deepEqual(shown([fly("BRE", "ZRH", "2027-03-01"), ride("Zürich HB", "Bremen Hbf", "2027-03-03"), fly("ZRH", "BRE", "2027-03-05", "2027-03-05", ["Ben"])], [hotel("2027-03-01", "2027-03-05")]), ["01 to 05: HHHH"]);
});

test("the limit is for each place, so a long stay does not hide a gap elsewhere", () => {
  assert.deepEqual(shown([fly("FRA", "BCN", "2027-03-01"), fly("BCN", "LIS", "2027-03-10"), fly("LIS", "FRA", "2027-03-18")]), [`01 to 18: ${"-".repeat(17)}`]);
});

test("a flight imported without a time does not leave in the small hours", () => {
  assert.deepEqual(shown([fly("FRA", "BCN", "2027-03-01"), fly("BCN", "FRA", "2027-03-03T00:00")]), ["01 to 03: --"]);
});

const missing = (...legs) => missingReturns(legs).map(({ city, names }) => `${city}: ${names.join(", ")}`);
test("each person's first city and last city must be the same", () => {
  const both = ["Anna", "Ben"];
  assert.deepEqual(missing(fly("FRA", "PMI", "2027-07-03", "2027-07-03", both)), ["Frankfurt: Anna, Ben"]);
  assert.deepEqual(missing(fly("FRA", "PMI", "2027-07-03", "2027-07-03", both), fly("PMI", "FRA", "2027-07-10")), ["Frankfurt: Ben"]);
  assert.deepEqual(missing(fly("FRA", "PMI", "2027-07-03", "2027-07-03", both), fly("PMI", "FRA", "2027-07-10", "2027-07-10", both)), []);
  assert.deepEqual(missing(fly("FRA", "PMI", "2027-07-03"), fly("PMI", "HAM", "2027-07-10")), ["Frankfurt: Anna"]);
});

test("another airport or the station of the same city is a way back, and so is one without Passengers", () => {
  assert.deepEqual(missing(fly("LHR", "PMI", "2027-07-03"), fly("PMI", "LGW", "2027-07-10")), []);
  assert.deepEqual(missing(ride("Zug", "Chur", "2027-07-03"), ride("Chur", "Zug", "2027-07-04")), []);
  assert.deepEqual(missing(fly("FRA", "PMI", "2027-07-03"), fly("PMI", "FRA", "2027-07-10", "2027-07-10", [])), []);
  assert.deepEqual(missing(fly("FRA", "PMI", "2027-07-03", "2027-07-03", [])), ["Frankfurt: "]);
  assert.deepEqual(missing(fly("", "", "2027-07-03")), []);
});

test("one person's weeks away do not hide another's gap", () => {
  const both = ["Anna", "Ben"];
  const legs = [fly("ZRH", "JFK", "2027-03-01", "2027-03-01", both), fly("JFK", "ZRH", "2027-03-05T20:00", "2027-03-06T09:00"), fly("JFK", "ZRH", "2027-03-26", "2027-03-26", ["Ben"])];
  assert.deepEqual(shown(legs, [hotel("2027-03-01", "2027-03-03")]), ["01 to 06: HH--W"]);
  assert.deepEqual(shown([fly("ZRH", "GVA", "2027-02-01", "2027-02-01", ["Ben"]), ...trip("ZRH", "NCE", "2027-03-01", "2027-03-05")]), ["01 to 05: ----"]);
});

test("a station typed by hand is found again under another spelling, but not under another name", () => {
  const out = fly("ZRH", "CDG", "2027-07-03");
  const back = (to) => missing(out, ride("Paris", to, "2027-07-10"));
  assert.deepEqual([back("Zürich HB"), back("Zurich HBF"), back("zürich")], [[], [], []]);
  assert.deepEqual(missing(ride("Zürich HBF", "Paris", "2027-07-03"), ride("Paris", "Zurich", "2027-07-10")), []);
  assert.deepEqual(missing(ride("St. Gallen", "Paris", "2027-07-03"), ride("Paris", "St. Moritz", "2027-07-10")), ["St. Gallen: Anna"]);
  assert.deepEqual(missing(ride("Bern", "Paris", "2027-07-03"), ride("Paris", "Bernau", "2027-07-10")), ["Bern: Anna"]);
});

test("for one person, the others still tell that they only joined on the way", () => {
  const legs = [fly("ZRH", "JFK", "2027-03-01"), fly("JFK", "ZRH", "2027-03-07"), fly("JFK", "BOS", "2027-03-04", "2027-03-04", ["Ben"])];
  const late = hotel("2027-03-06", "2027-03-07");
  assert.deepEqual(staysOf(legs, [late], "Ben").map(({ from, to }) => [from, to]), [["2027-03-06", "2027-03-07"]]);
});
