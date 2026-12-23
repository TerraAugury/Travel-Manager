// Merging Trip B into Trip A, on real SQLite.
import assert from "node:assert/strict";
import { sqliteTest, openApp, CO_EDITOR, OWNER, STRANGER, TRIP_A, TRIP_B } from "./sqliteD1.js";

const LH438 = { flightNumber: "LH438", departureAirportCode: "FRA", departureScheduledLocal: "2026-03-01T09:00" };
const HOTEL = { hotelName: "Hilton", checkInDate: "2026-03-01", checkOutDate: "2026-03-04", paxCount: 2, paymentType: "prepaid" };

const merge = (app, userId = OWNER, into = TRIP_A, from = TRIP_B) =>
  app.call("POST", `/trips/${into}/merge`, { sourceTripId: from }, userId);
const list = async (app, kind) => (await app.call("GET", `/trips/${TRIP_A}/${kind}`)).body.items;

async function withFlights(inA, inB) {
  const app = await openApp();
  for (const [tripId, flights] of [[TRIP_A, inA], [TRIP_B, inB]]) {
    for (const flight of flights) assert.equal((await app.call("POST", `/trips/${tripId}/flights`, flight)).status, 201);
  }
  return app;
}

sqliteTest("a merge moves flights, hotels and Passengers, and deletes the other Trip", async () => {
  const app = await withFlights(
    [{ ...LH438, passengerNames: ["Alice"] }],
    [{ ...LH438, flightNumber: "LH439", passengerNames: ["Bob"] }]
  );
  await app.call("POST", `/trips/${TRIP_B}/hotels`, { ...HOTEL, passengerNames: ["Carol"] });
  const res = await merge(app);
  assert.equal(res.status, 200);
  assert.deepEqual([res.body.id, res.body.start_date, res.body.end_date], [TRIP_A, "2026-03-01", "2026-03-04"]);
  assert.deepEqual((await list(app, "flights")).map((f) => [f.flight_number, f.passenger_names]), [["LH438", ["Alice"]], ["LH439", ["Bob"]]]);
  assert.deepEqual((await list(app, "hotels")).map((h) => h.passenger_names), [["Carol"]]);
  assert.deepEqual((await list(app, "passengers")).map((p) => p.name), ["Alice", "Bob", "Carol"]);
  assert.deepEqual(app.snapshot().trips.map((t) => t.id), [TRIP_A]);
});

sqliteTest("the same flight in both Trips becomes one, with everyone and every known detail", async () => {
  const app = await withFlights(
    [{ ...LH438, airline: "Lufthansa", passengerNames: ["Alice", "Bob"] }],
    [{ ...LH438, flightNumber: "lh 438", airline: "LH", pnr: "ABC123", arrivalScheduledLocal: "2026-03-01T12:00", passengerNames: ["Bob", "Carol"] }]
  );
  await merge(app);
  const flights = await list(app, "flights");
  assert.equal(flights.length, 1);
  assert.deepEqual(flights[0].passenger_names, ["Alice", "Bob", "Carol"]);
  assert.deepEqual([flights[0].airline, flights[0].pnr, flights[0].arrival_scheduled_local], ["Lufthansa", "ABC123", "2026-03-01T12:00"]);
});

for (const [what, a, b] of [
  ["another booking", { pnr: "AAA111" }, { pnr: "BBB222" }],
  ["another day", {}, { departureScheduledLocal: "2026-03-02T09:00" }],
  ["another leg", {}, { departureAirportCode: "JFK" }],
  ["another destination", { arrivalAirportCode: "JFK" }, { arrivalAirportCode: "SIN" }],
  ["another time, without airports,", { departureAirportCode: null }, { departureAirportCode: null, departureScheduledLocal: "2026-03-01T20:00" }]
]) {
  sqliteTest(`the same flight number for ${what} stays a flight of its own`, async () => {
    const app = await withFlights([{ ...LH438, ...a }], [{ ...LH438, ...b }]);
    await merge(app);
    assert.equal((await list(app, "flights")).length, 2);
  });
}

sqliteTest("two bookings of a flight without a PNR in the Trip lose neither PNR", async () => {
  const app = await withFlights([LH438], [{ ...LH438, pnr: "AAA111" }, { ...LH438, pnr: "BBB222" }]);
  await merge(app);
  assert.deepEqual((await list(app, "flights")).map((f) => f.pnr).sort(), ["AAA111", "BBB222"]);
});

sqliteTest("people the other Trip was shared with keep access to its flights", async () => {
  const app = await openApp();
  const share = app.db.prepare("INSERT INTO trip_shares (id, owner_user_id, shared_with_user_id, trip_id) VALUES (?, ?, ?, ?)");
  share.run("a-co", OWNER, CO_EDITOR, TRIP_A);
  share.run("b-co", OWNER, CO_EDITOR, TRIP_B); // on both: one Share remains
  share.run("b-stranger", OWNER, STRANGER, TRIP_B);
  await merge(app);
  const shares = app.db.prepare("SELECT shared_with_user_id AS who FROM trip_shares WHERE trip_id = ? ORDER BY who").all(TRIP_A);
  assert.deepEqual(shares.map((s) => s.who), [CO_EDITOR, STRANGER]);
  assert.equal((await app.call("GET", `/trips/${TRIP_A}`, null, STRANGER)).status, 200);
});

sqliteTest("notes of both Trips are kept, and dates set by hand cover both", async () => {
  const app = await openApp();
  await app.call("PATCH", `/trips/${TRIP_A}`, { notes: "Visa", startDate: "2026-03-10", endDate: "2026-03-12" });
  await app.call("PATCH", `/trips/${TRIP_B}`, { notes: "Car" });
  await app.call("POST", `/trips/${TRIP_B}/hotels`, HOTEL);
  const { body } = await merge(app);
  assert.deepEqual([body.notes, body.start_date, body.end_date], ["Visa\n\nCar", "2026-03-01", "2026-03-12"]);
});

sqliteTest("only the Owner of both Trips can merge them", async () => {
  const app = await withFlights([LH438], [LH438]);
  app.db.prepare("INSERT INTO trips (id, owner_user_id, name) VALUES (?, ?, 'Theirs')").run(STRANGER, STRANGER);
  const before = app.snapshot();
  const notFound = { status: 404, body: { error: "Trip not found." } };
  assert.deepEqual(await merge(app, CO_EDITOR), notFound);
  assert.deepEqual(await merge(app, OWNER, TRIP_A, STRANGER), notFound);
  assert.deepEqual(await merge(app, OWNER, STRANGER, TRIP_A), notFound);
  assert.equal((await merge(app, OWNER, TRIP_A, TRIP_A)).status, 400);
  assert.equal((await merge(app, OWNER, TRIP_A, "x")).status, 400);
  assert.deepEqual(app.snapshot(), before);
});

sqliteTest("a merge failing part-way changes nothing", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = await withFlights([{ ...LH438, passengerNames: ["Alice"] }], [{ ...LH438, pnr: "ABC123", passengerNames: ["Bob"] }]);
  const before = app.snapshot();
  app.failOnInsert("trip_passengers");
  assert.equal((await merge(app)).status, 500);
  assert.deepEqual(app.snapshot(), before);
});

sqliteTest("a merge moves trains with their Passengers, and combines none", async () => {
  const app = await openApp();
  const train = { trainNumber: "ICE 585", departureStationName: "Hamburg Hbf", departureCountry: "DE", departureScheduledLocal: "2026-03-05T09:01", arrivalStationName: "Bonn Hbf", arrivalCountry: "DE" };
  for (const [tripId, name] of [[TRIP_A, "Alice"], [TRIP_B, "Bob"]]) {
    assert.equal((await app.call("POST", `/trips/${tripId}/trains`, { trains: [{ ...train, passengerNames: [name] }] })).status, 201);
  }
  const res = await merge(app);
  assert.deepEqual([res.body.start_date, res.body.end_date], ["2026-03-05", "2026-03-05"]);
  assert.deepEqual((await list(app, "trains")).flatMap((t) => t.passenger_names).sort(), ["Alice", "Bob"]);
  assert.deepEqual((await list(app, "passengers")).map((p) => p.name), ["Alice", "Bob"]);
});
