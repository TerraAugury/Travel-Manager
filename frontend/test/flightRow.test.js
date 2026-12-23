// The boarding pass shared by Trips, Upcoming and Today.
import test from "node:test";
import assert from "node:assert/strict";
import { toFlight } from "../src/flight.js";
import { boardingPass } from "../src/flightCards.js";
import { boardingPasses } from "../src/passes.js";

function flight(id, [from, departs], [to, arrives], extra = {}, tripId = "") {
  return toFlight({
    id, flight_number: id, airline: "Lufthansa", passenger_names: ["Anna"],
    departure_airport_code: from, departure_airport_name: `${from} airport`, departure_scheduled_local: departs,
    arrival_airport_code: to, arrival_airport_name: `${to} airport`, arrival_scheduled_local: arrives, ...extra
  }, tripId);
}
const flightRow = (flights, options) => boardingPasses(flights).map((pass) => boardingPass(pass, options)).join("");
const summary = (html) => html.split("</summary>")[0];
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const CYPRUS = [
  flight("LH2400", ["HAM", "2999-12-22T06:45"], ["MUC", "2999-12-22T08:05"], { passenger_names: ["Ben", "Clara"], pnr: "DEF567" }),
  flight("LH1800", ["MUC", "2999-12-22T09:55"], ["PMI", "2999-12-22T14:20"], { passenger_names: ["Ben", "Clara"], pnr: "DEF567" })
];

test("closed, a Connection is its whole route: first departure, stop, last arrival", () => {
  const html = flightRow(CYPRUS);
  assert.equal(html.match(/<details/g).length, 1);
  assert.match(text(summary(html)), /^LH2400, LH1800 Lufthansa HAM 06:45 HAM airport 1 stop MUC PMI 14:20 PMI airport Ben Clara/);
  assert.doesNotMatch(text(summary(html)), /08:05|09:55|Layover/);
});

test("opened, it shows the flights with the Layover between them, then the PNR once and the buttons of each flight", () => {
  const html = flightRow(CYPRUS).split("</summary>")[1];
  assert.match(text(html), /^LH2400 Lufthansa 06:45 HAM airport \(HAM\) 08:05 MUC airport \(MUC\) Layover 1h 50m in MUC LH1800 Lufthansa 09:55 MUC airport \(MUC\) 14:20 PMI airport \(PMI\) PNR DEF567 Copy LH2400 Edit flight .* LH1800 Edit flight/);
  assert.equal(html.match(/data-copy="DEF567"/g).length, 1);
  const [, first, second] = html.split('class="row-actions"');
  assert.match(first, /data-edit-flight="LH2400".*data-del-flight="LH2400"/s);
  assert.match(second, /data-edit-flight="LH1800".*data-del-flight="LH1800"/s);
});

test("the total time shows only when both timezones are known", () => {
  assert.doesNotMatch(text(flightRow(CYPRUS)), /7h 35m/);
  const zoned = [{ ...CYPRUS[0], departureExact: true, departureInstant: 0 }, { ...CYPRUS[1], arrivalExact: true, arrivalInstant: 395 * 60000 }];
  assert.match(text(summary(flightRow(zoned))), /1 stop MUC 6h 35m/);
});

test("a flight under two PNRs is one pass; opened, each PNR and each booking says whose it is", () => {
  const [first] = CYPRUS;
  const html = flightRow([first, { ...first, id: "other", pnr: "ABC234", passengers: ["Dan"], arrivalLocal: "2999-12-22T08:10", arrivalTime: "08:10" }]);
  assert.equal(html.match(/<details/g).length, 1);
  assert.match(text(summary(html)), /06:45 .* 08:05 .*Saved for Dan: 06:45 to 08:10 Ben Clara Dan/);
  assert.match(text(html), /Ben Clara PNR DEF567 Copy .*Dan PNR ABC234 Copy/);
  const [, mine, other] = html.split('class="booking"');
  assert.match(text(mine), /Ben Clara PNR DEF567 Copy Edit flight/);
  assert.match(mine, /data-edit-flight="LH2400".*data-del-flight="LH2400"/s);
  assert.match(text(other), /Dan PNR ABC234 Copy Edit flight/);
  assert.match(other, /data-edit-flight="other".*data-del-flight="other"/s);
  assert.doesNotMatch(text(html), /Saved for Ben/);
});

test("a pass says who else is on a flight, and if it was saved for them with another time", () => {
  const dan = { ...CYPRUS[0], id: "b1", pnr: "BBB", passengers: ["Dan"], departureLocal: "2999-12-22T07:00", departureTime: "07:00" };
  const html = flightRow([...CYPRUS, dan, flight("LH7", ["MUC", "2999-12-22T11:05"], ["CDG", "2999-12-22T12:40"], { passenger_names: ["Dan"], pnr: "BBB" })]);
  const [mine, his] = html.split('<div class="pass"').slice(1).map(text);
  assert.match(mine, /LH2400 saved for Dan: 07:00 to 08:05.*Also on this flight: Dan/);
  assert.match(his, /HAM 07:00 .* 1 stop MUC CDG 12:40 .*Also on this flight: Ben, Clara.*Layover 3h 00m in MUC/);
});

for (const [name, departs, arrives, mark, words] of [
  ["the next day", "2999-03-26T13:35", "2999-03-27T09:55", "+1", "next day"],
  ["two days later", "2999-12-31T23:50", "3000-01-02T06:00", "+2", "2 days later"],
  ["the day before, across the date line", "2999-03-02T00:30", "2999-03-01T17:00", "-1", "day before"]
]) {
  test(`a flight that lands ${name} says so next to its arrival time`, () => {
    const html = summary(flightRow([flight("LH716", ["FRA", departs], ["HND", arrives])]));
    assert.match(html, new RegExp(`${arrives.slice(11)}</span><span class="day-shift"[^>]*>\\${mark}<`));
    assert.match(text(html), new RegExp(words));
  });
}

test("a flight that lands the same day, or has no arrival time, has no day mark", () => {
  assert.doesNotMatch(flightRow(CYPRUS), /day-shift/);
  assert.doesNotMatch(flightRow([flight("LH1", ["FRA", "2999-01-01T10:00"], ["HND", null])]), /day-shift/);
});

test("only a flight that has landed is marked as past", () => {
  assert.doesNotMatch(flightRow(CYPRUS), /Past/);
  const old = [flight("LH1", ["HAM", "1999-01-01T10:00"], ["MUC", "1999-01-01T11:00"])];
  assert.match(flightRow(old), /class="[^"]*past.*Past/s);
});

test("names, numbers and airports are escaped", () => {
  const bad = "<img src=x>";
  const html = flightRow([flight(bad, [bad, "2999-01-01T10:00"], [bad, "2999-01-01T11:00"], { airline: bad, pnr: bad, passenger_names: [bad] }, "t")], { tripNames: new Map([["t", bad]]) });
  assert.doesNotMatch(html, /<img/i);
});

const saved = (id, name, departs, arrives, extra, tripId) => flight("LX 794", ["PMI", `2999-09-24T${departs}`], ["ZRH", arrives && `2999-09-24T${arrives}`], { id, passenger_names: [name], ...extra }, tripId);

test("what one booking lacks comes from the other, and is not called another time", () => {
  const html = flightRow([
    saved("a", "Anna", "14:20", null, { airline: "", departure_airport_name: "" }),
    saved("b", "Ben", "14:20", "16:35", { airline: "Swiss", departure_airport_name: "Palma" })
  ]);
  assert.match(text(summary(html)), /^LX 794 Swiss PMI 14:20 Palma ZRH 16:35/);
  assert.doesNotMatch(text(html), /--:--|Saved for/);
});

test("a booking that lands on another day than the pass says so", () => {
  const night = (id, name, day) => flight("LH9", ["JFK", "2999-09-24T22:00"], ["FRA", `2999-09-${day}T06:00`], { id, passenger_names: [name] });
  assert.match(text(flightRow([night("a", "Anna", 25), night("b", "Ben", 26)])), /Saved for Ben: 22:00 to 06:00 \+2/);
});

test("flights without airports are one when number and time agree, and two when the time differs", () => {
  const none = { departure_airport_code: "", arrival_airport_code: "" };
  const passes = (time) => flightRow([saved("a", "Anna", "14:20", "16:35", none), saved("b", "Ben", time, "16:35", none)]).match(/<details/g).length;
  assert.equal(passes("14:20"), 1);
  assert.equal(passes("18:00"), 2);
});

test("bookings of one flight in two Trips name their Trip, and the pass keeps its name when one is deleted", () => {
  const both = [saved("a", "Anna", "14:20", "16:35", {}, "t1"), saved("b", "Anna", "14:20", "16:35", {}, "t2")];
  const tripNames = new Map([["t1", "Spain"], ["t2", "Zurich"]]);
  const html = flightRow(both, { tripNames });
  const [, first, second] = html.split('class="booking"');
  assert.match(text(first), /Anna Spain/);
  assert.match(text(second), /Anna Zurich/);
  const row = (markup) => /data-row="([^"]+)"/.exec(markup)[1];
  assert.equal(row(html), row(flightRow(both.slice(1), { tripNames })));
});

test("after a night, the pass shows +1, and the second flight its own day", () => {
  const html = flightRow([
    flight("OS 368", ["CDG", "2999-01-28T20:10"], ["ZRH", "2999-01-28T22:05"], { pnr: "P" }),
    flight("LX 795", ["ZRH", "2999-01-29T12:30"], ["PMI", "2999-01-29T16:30"], { pnr: "P" })
  ]);
  assert.match(text(summary(html)), /CDG 20:10 .*1 stop ZRH PMI 16:30 \+1 next day/);
  assert.match(text(html), /Layover 14h 25m in ZRH LX 795, Tue 29 Jan 2999/);
});
