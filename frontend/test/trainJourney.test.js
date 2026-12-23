// From a journey in the search results to the trains that are saved.
import test from "node:test";
import assert from "node:assert/strict";
import { completeJourney, journeyRow } from "../src/trainJourney.js";

const HAMBURG = { name: "Hamburg Hbf", country: "DE", latitude: 53.5524, longitude: 10.0075, timezone: "Europe/Berlin" };
const MUENCHEN = { name: "München Hbf", country: "DE", latitude: 48.1402, longitude: 11.5583, timezone: "Europe/Berlin" };
const SUEDKREUZ = { name: "S Südkreuz Bhf (Berlin)", latitude: 52.475, longitude: 13.365 };
const side = (name, station, time) => ({ [`${name}StationName`]: station.name, [`${name}Country`]: null, [`${name}Latitude`]: station.latitude, [`${name}Longitude`]: station.longitude, [`${name}Timezone`]: "Europe/Berlin", [`${name}ScheduledLocal`]: time });
const train = (trainNumber, from, departs, to, arrives) => ({ trainNumber, operator: "DB", ...side("departure", from, `2027-02-17T${departs}`), ...side("arrival", to, `2027-02-17T${arrives}`), providerTripIds: "id" });
const feed = (station) => ({ ...station, name: station.name.toUpperCase(), latitude: station.latitude + 0.001 }); // 110 m away
const DIRECT = { minutes: 340, trains: [train("ICE 585", feed(HAMBURG), "09:01", feed(MUENCHEN), "14:41")] };
const CHANGE = { minutes: 357, trains: [train("ICE 175", HAMBURG, "09:34", SUEDKREUZ, "11:35"), train("ICE 1507", SUEDKREUZ, "11:43", MUENCHEN, "15:31")] };
const names = (trains) => trains.map((row) => [row.departureStationName, row.departureCountry, row.arrivalStationName, row.arrivalCountry]);
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("the ends of a journey have the name and country of the stations that were chosen", async () => {
  const trains = await completeJourney(DIRECT, HAMBURG, MUENCHEN, () => assert.fail("not asked"));
  assert.deepEqual(names(trains), [["Hamburg Hbf", "DE", "München Hbf", "DE"]]);
  assert.equal(trains[0].departureLatitude, HAMBURG.latitude + 0.001);
});

test("a train from another station nearby is saved with the station it leaves from", async () => {
  const europe = { name: "Lille Europe", country: "FR", latitude: 50.6392, longitude: 3.0755 };
  const flandres = { name: "Gare Lille Flandres", latitude: 50.6362, longitude: 3.0708 };
  const journey = { minutes: 1, trains: [train("OUIGO 7835", flandres, "11:57", MUENCHEN, "15:00")] };
  const trains = await completeJourney(journey, europe, MUENCHEN, async () => ({ name: "Lille Flandres", country: "FR", latitude: 50.6362, longitude: 3.0708 }));
  assert.deepEqual(names(trains)[0].slice(0, 2), ["Lille Flandres", "FR"]);
  assert.match(text(journeyRow(journey, 0, { from: europe, to: MUENCHEN, date: "2027-02-17" })), /from Gare Lille Flandres/);
});

test("two stations next to each other are told apart", async () => {
  const kingsCross = { name: "London King's Cross", country: "GB", latitude: 51.5309, longitude: -0.1233 };
  const stPancras = { name: "St-Pancras-International", latitude: 51.5319, longitude: -0.1264 }; // 240 m away
  const journey = { minutes: 1, trains: [train("EST 9015", stPancras, "08:01", MUENCHEN, "18:00")] };
  const known = async () => ({ name: "London St Pancras International", country: "GB", latitude: 51.5319, longitude: -0.1264 });
  assert.equal((await completeJourney(journey, kingsCross, MUENCHEN, known))[0].departureStationName, "London St Pancras International");
  assert.match(text(journeyRow(journey, 0, { from: kingsCross, to: MUENCHEN, date: "2027-02-17" })), /from St-Pancras-International/);
});

test("a station where people change is asked for once, and its name and country are used", async () => {
  const asked = [];
  const trains = await completeJourney(CHANGE, HAMBURG, MUENCHEN, async (...place) => { asked.push(place); return { name: "Berlin Südkreuz", country: "DE", latitude: 52.475, longitude: 13.365 }; });
  assert.deepEqual(names(trains), [["Hamburg Hbf", "DE", "Berlin Südkreuz", "DE"], ["Berlin Südkreuz", "DE", "München Hbf", "DE"]]);
  assert.deepEqual(asked, [[52.475, 13.365]]);
});

test("a station that cannot be asked for keeps its name, without a country", async () => {
  for (const answer of [async () => null, async () => { throw new Error("down"); }]) {
    assert.deepEqual(names(await completeJourney(CHANGE, HAMBURG, MUENCHEN, answer))[0], ["Hamburg Hbf", "DE", "S Südkreuz Bhf (Berlin)", null]);
  }
});

test("a result shows its times, trains, duration and change", () => {
  const search = { from: HAMBURG, to: MUENCHEN, date: "2027-02-17" };
  assert.equal(text(journeyRow(DIRECT, 0, search)), "09:01 14:41 ICE 585 5h 40m");
  assert.equal(text(journeyRow(CHANGE, 1, search)), "09:34 15:31 ICE 175, ICE 1507 5h 57m, 1 change, S Südkreuz Bhf (Berlin)");
  assert.match(journeyRow(CHANGE, 1, search), /data-journey="1"/);
});

test("a train after midnight, or one that arrives the next day, says so", () => {
  const night = { minutes: 400, trains: [{ ...DIRECT.trains[0], departureScheduledLocal: "2027-02-18T00:20", arrivalScheduledLocal: "2027-02-18T07:00" }] };
  assert.match(text(journeyRow(night, 0, { from: HAMBURG, to: MUENCHEN, date: "2027-02-17" })), /Thu 18 Feb 2027/);
  const over = { minutes: 400, trains: [{ ...DIRECT.trains[0], departureScheduledLocal: "2027-02-17T23:20", arrivalScheduledLocal: "2027-02-18T07:00" }] };
  assert.match(text(journeyRow(over, 0, { from: HAMBURG, to: MUENCHEN, date: "2027-02-17" })), /07:00 \+1/);
});

test("names from the timetable are shown as text", () => {
  const evil = { minutes: 1, trains: [{ ...CHANGE.trains[0], trainNumber: "<img>", arrivalStationName: "<b>" }, CHANGE.trains[1]] };
  assert.doesNotMatch(journeyRow(evil, 0, { from: HAMBURG, to: MUENCHEN, date: "2027-02-17" }), /<img>|<b>/);
});
