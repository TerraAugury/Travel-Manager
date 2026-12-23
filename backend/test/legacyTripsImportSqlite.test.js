import assert from "node:assert/strict";
import { sqliteTest, openApp, OWNER, CO_EDITOR, TRIP_A } from "./sqliteD1.js";

const flight = (extra = {}) => ({
  flightDate: "2026-04-01",
  paxNames: ["Alice"],
  route: { flightNumber: "LX1", departure: { iata: "LUX" }, arrival: { iata: "LHR" } },
  ...extra
});
const hotel = (checkOutDate) => ({
  hotelName: "Hilton", checkInDate: "2026-04-03", checkOutDate, paxCount: 1, paxNames: ["alice", "Bob"]
});

sqliteTest("import replaces the Owner's Trips and nobody else's", async () => {
  const { call, db } = await openApp();
  db.prepare("INSERT INTO trips (id, owner_user_id, name) VALUES ('t-other', ?, 'Other')").run(CO_EDITOR);
  const res = await call("PUT", "/sync/trips", [{ name: "New", records: [flight()], hotels: [hotel("2026-04-05")] }]);
  assert.equal(res.status, 200);
  assert.equal(res.body.importedTrips, 1);
  const [trip, ...others] = res.body.items;
  assert.equal(others.length, 0);
  assert.equal(trip.name, "New");
  assert.deepEqual(trip.records[0].paxNames, ["alice"]);
  assert.deepEqual(trip.hotels[0].paxNames, ["alice", "Bob"]);
  assert.deepEqual(
    db.prepare("SELECT name FROM trips ORDER BY name").all().map((t) => t.name),
    ["New", "Other"]
  );
  const picker = await call("GET", `/trips/${trip.id}/passengers`);
  assert.deepEqual(picker.body.items.map((p) => p.name), ["alice", "Bob"]);
});

sqliteTest("an import that fails part-way keeps the old Trips and adds nothing", async (t) => {
  t.mock.method(console, "error", () => {});
  const { call, snapshot } = await openApp();
  await call("POST", `/trips/${TRIP_A}/flights`, { flightNumber: "LH1", passengerNames: ["Zoe"] });
  const before = snapshot();
  // The schema rejects a stay that ends before it starts.
  const res = await call("PUT", "/sync/trips", [
    { name: "Fine", records: [flight()] },
    { name: "Broken", hotels: [hotel("2026-04-01")] }
  ]);
  assert.equal(res.status, 500);
  assert.deepEqual(snapshot(), before);
});

sqliteTest("an imported local time and timezone are stored", async () => {
  const { call, db } = await openApp();
  const route = {
    flightNumber: "LX1",
    departure: { iata: "LUX", scheduled: "2026-04-01T06:00:00.000Z", scheduledLocal: "2026-04-01T08:00", timezone: "Europe/Luxembourg" },
    arrival: { iata: "LHR", scheduled: "2026-04-01T07:00:00.000Z", scheduledLocal: "2026-04-01T08:10", timezone: "Europe/London" }
  };
  await call("PUT", "/sync/trips", [{ name: "Locals", records: [flight({ route })] }], OWNER);
  const row = db.prepare(`SELECT departure_scheduled, departure_scheduled_local, departure_timezone,
    arrival_scheduled, arrival_scheduled_local, arrival_timezone FROM flight_records`).get();
  assert.deepEqual({ ...row }, {
    departure_scheduled: "2026-04-01T06:00:00.000Z",
    departure_scheduled_local: "2026-04-01T08:00",
    departure_timezone: "Europe/Luxembourg",
    arrival_scheduled: "2026-04-01T07:00:00.000Z",
    arrival_scheduled_local: "2026-04-01T08:10",
    arrival_timezone: "Europe/London"
  });
});

sqliteTest("a local time without a UTC one is not stored as midnight UTC", async () => {
  const { call, db } = await openApp();
  const route = { flightNumber: "LX1", departure: { iata: "LUX", scheduledLocal: "2026-04-01T08:00" }, arrival: { iata: "LHR" } };
  await call("PUT", "/sync/trips", [{ name: "Locals", records: [flight({ route })] }]);
  assert.equal(db.prepare("SELECT departure_scheduled AS d FROM flight_records").get().d, "2026-04-01T08:00:00.000Z");
});

sqliteTest("an import without Trips is refused and deletes nothing", async () => {
  const { call, snapshot } = await openApp();
  const before = snapshot();
  for (const body of [[], { items: [] }, { trips: [] }]) assert.equal((await call("PUT", "/sync/trips", body)).status, 400);
  assert.deepEqual(snapshot(), before);
});

sqliteTest("a flight without an arrival time comes back from a backup without one", async () => {
  const { call } = await openApp();
  await call("POST", `/trips/${TRIP_A}/flights`, { flightNumber: "LX1", departureScheduled: "2026-04-01T10:00", departureScheduledLocal: "2026-04-01T10:00", passengerNames: ["Zoe"] });
  await call("PUT", "/sync/trips", (await call("GET", "/sync/trips")).body);
  const [{ route }] = (await call("GET", "/sync/trips")).body.flatMap(({ records }) => records);
  assert.deepEqual([route.departure.scheduledLocal, route.arrival.scheduledLocal, route.arrival.scheduled], ["2026-04-01T10:00", null, null]);
});
