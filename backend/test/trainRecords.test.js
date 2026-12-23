// What is special about the trains of a Trip, on real SQLite. The rest is in tripRecordRoutes.test.js.
import assert from "node:assert/strict";
import { sqliteTest, openApp, TRIP_A } from "./sqliteD1.js";

const TRAIN = {
  trainNumber: "ICE 585", departureStationName: "Hamburg Hbf", departureCountry: "DE", departureScheduledLocal: "2026-03-01T09:01",
  arrivalStationName: "München Hbf", arrivalCountry: "DE", passengerNames: ["Alice"]
};
const HOTEL = { hotelName: "Hilton", checkInDate: "2026-03-01", checkOutDate: "2026-03-04", paxCount: 1, paymentType: "prepaid" };
const TRAINS = `/trips/${TRIP_A}/trains`;
const add = (app, ...trains) => app.call("POST", TRAINS, { trains });
const list = async (app, kind = "trains") => (await app.call("GET", `/trips/${TRIP_A}/${kind}`)).body.items;

sqliteTest("the trains of one journey are saved together, in the order they leave", async () => {
  const app = await openApp();
  const later = { ...TRAIN, trainNumber: "ICE 1507", departureScheduledLocal: "2026-03-01T11:43", passengerNames: ["Bob"] };
  const res = await add(app, later, TRAIN);
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.items.map((t) => [t.train_number, t.passenger_names]), [["ICE 1507", ["Bob"]], ["ICE 585", ["Alice"]]]);
  assert.deepEqual((await list(app)).map((t) => [t.train_number, t.passenger_names]), [["ICE 585", ["Alice"]], ["ICE 1507", ["Bob"]]]);
});

sqliteTest("a journey that cannot be saved whole is not saved at all", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = await openApp();
  const before = app.snapshot();
  assert.equal((await add(app, TRAIN, { ...TRAIN, arrivalStationName: "" })).status, 400);
  app.failOnInsert("train_passengers");
  assert.equal((await add(app, { ...TRAIN, passengerNames: [] }, TRAIN)).status, 500);
  assert.deepEqual(app.snapshot(), before);
});

for (const [what, change, error] of [
  ["no number", { trainNumber: " " }, "trainNumber is required."],
  ["no station", { departureStationName: "" }, "departureStationName is required."],
  ["no country", { arrivalCountry: null }, "arrivalCountry is required."],
  ["a country name", { arrivalCountry: "Germany" }, "arrivalCountry must be a country code of two letters."],
  ["three letters", { arrivalCountry: "ZZZ" }, "arrivalCountry must be a country code of two letters."],
  ["no departure", { departureScheduledLocal: "" }, "departureScheduledLocal is required."],
  ["a latitude off the earth", { departureLatitude: 91, departureLongitude: 10 }, "departureLatitude and departureLongitude must be a place."],
  ["half a place", { departureLongitude: 10 }, "departureLatitude and departureLongitude must be a place."],
  ["a day that does not exist", { departureScheduledLocal: "2026-02-31T09:00" }, "departureScheduledLocal must be YYYY-MM-DDTHH:mm."],
  ["a time that does not exist", { arrivalScheduledLocal: "2026-03-01T25:99" }, "arrivalScheduledLocal must be YYYY-MM-DDTHH:mm."],
  ["an arrival before its departure", { arrivalScheduledLocal: "2026-02-26T14:41" }, "The train arrives before it leaves. Check the date of the arrival."],
  ["no such timezone", { departureTimezone: "Europe/Atlantis" }, "departureTimezone must be a valid timezone identifier."]
]) {
  sqliteTest(`a train with ${what} is refused`, async () => {
    const res = await add(await openApp(), { ...TRAIN, ...change });
    assert.deepEqual(res, { status: 400, body: { error } });
  });
}

sqliteTest("one request takes 1 to 8 trains", async () => {
  const app = await openApp();
  for (const body of [{}, { trains: [] }, { trains: "x" }, { trains: Array(9).fill(TRAIN) }]) {
    assert.deepEqual(await app.call("POST", TRAINS, body), { status: 400, body: { error: "trains must be a list of 1 to 8." } });
  }
  assert.equal((await add(app, ...Array(8).fill(TRAIN))).status, 201);
});

sqliteTest("a station typed by hand has the timezone of a country with one, else none", async () => {
  const app = await openApp();
  await add(app, { ...TRAIN, departureCountry: "fr", arrivalCountry: "US" });
  const [train] = await list(app);
  assert.deepEqual([train.departure_country, train.departure_timezone, train.arrival_timezone], ["FR", "Europe/Paris", null]);
});

sqliteTest("a corrected train loses its old live status", async () => {
  const app = await openApp();
  const { body: { items: [{ id }] } } = await add(app, TRAIN);
  app.db.prepare("UPDATE train_records SET live_json = '{}', live_at = 1").run();
  const res = await app.call("PATCH", `${TRAINS}/${id}`, { ...TRAIN, departureScheduledLocal: "2026-03-01T09:21" });
  assert.deepEqual([res.status, res.body.live_json, res.body.live_at], [200, null, null]);
});

sqliteTest("a Trip with only a night train lasts from its departure to its arrival", async () => {
  const app = await openApp();
  await add(app, { ...TRAIN, departureScheduledLocal: "2026-03-01T22:00", arrivalScheduledLocal: "2026-03-02T09:00" });
  const { body } = await app.call("GET", `/trips/${TRIP_A}`);
  assert.deepEqual([body.start_date, body.end_date], ["2026-03-01", "2026-03-02"]);
});

sqliteTest("someone with only a train stays on the Trip when a hotel is deleted", async () => {
  const app = await openApp();
  await add(app, TRAIN);
  const { body: { id } } = await app.call("POST", `/trips/${TRIP_A}/hotels`, { ...HOTEL, passengerNames: ["Bob"] });
  await app.call("DELETE", `/trips/${TRIP_A}/hotels/${id}`);
  assert.deepEqual((await list(app, "passengers")).map((p) => p.name), ["Alice"]);
});

sqliteTest("a train to the west may arrive at an earlier time on the clock", async () => {
  const res = await add(await openApp(), { ...TRAIN, departureCountry: "FR", departureScheduledLocal: "2026-03-01T08:12", arrivalCountry: "GB", arrivalScheduledLocal: "2026-03-01T07:59" });
  assert.equal(res.status, 201);
});

sqliteTest("a train in the hour that comes twice in October is not refused", async () => {
  const res = await add(await openApp(), { ...TRAIN, departureScheduledLocal: "2026-10-25T02:40", arrivalScheduledLocal: "2026-10-25T02:10" });
  assert.equal(res.status, 201);
});
