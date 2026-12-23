// Trains in a backup, on real SQLite.
import assert from "node:assert/strict";
import { sqliteTest, openApp, OWNER, TRIP_A } from "./sqliteD1.js";

const TRAIN = {
  trainNumber: "ICE 585", operator: "DB", bookingReference: "R1", providerTripIds: "a\nb",
  departureStationName: "Hamburg Hbf", departureCountry: "DE", departureLatitude: 53.55, departureLongitude: 10.01,
  departureTimezone: "Europe/Berlin", departureScheduledLocal: "2026-03-01T09:01",
  arrivalStationName: "Wien Hbf", arrivalCountry: "AT", arrivalScheduledLocal: "2026-03-01T19:41", passengerNames: ["Alice", "Bob"]
};

sqliteTest("a train comes back from a backup as it was, without its live status", async () => {
  const app = await openApp();
  await app.call("POST", `/trips/${TRIP_A}/trains`, { trains: [TRAIN] });
  app.db.prepare("UPDATE train_records SET live_json = ?, live_at = 5").run('{"known":true}');
  const backup = (await app.call("GET", "/sync/trips")).body;
  const [{ id, createdAt, live, liveAt, ...train }] = backup.find((trip) => trip.id === TRIP_A).trains;
  assert.ok(id && createdAt);
  assert.deepEqual([live, liveAt], [{ known: true }, 5]);
  assert.deepEqual(train, {
    paxNames: ["Alice", "Bob"], trainNumber: "ICE 585", operator: "DB", bookingReference: "R1", providerTripIds: "a\nb",
    departure: { station: "Hamburg Hbf", country: "DE", latitude: 53.55, longitude: 10.01, timezone: "Europe/Berlin", scheduledLocal: "2026-03-01T09:01" },
    arrival: { station: "Wien Hbf", country: "AT", latitude: null, longitude: null, timezone: "Europe/Vienna", scheduledLocal: "2026-03-01T19:41" }
  });

  const { body: { items } } = await app.call("PUT", "/sync/trips", backup);
  const [again] = items.flatMap((trip) => trip.trains);
  assert.deepEqual({ ...again, id, createdAt }, { id, createdAt, ...train, live: null, liveAt: null });
});

sqliteTest("a backup from before trains is imported, and its Trips have none", async () => {
  const app = await openApp();
  const { status, body } = await app.call("PUT", "/sync/trips", [{ name: "Old", records: [], hotels: [] }]);
  assert.equal(status, 200);
  assert.deepEqual(body.items.filter((trip) => trip.name === "Old").map((trip) => trip.trains), [[]]);
});

for (const trains of [[{ trainNumber: "ICE 585", arrival: {} }], "x", [null]]) {
  sqliteTest(`a backup with broken trains (${JSON.stringify(trains)}) changes nothing`, async () => {
    const app = await openApp();
    const before = app.snapshot();
    const { status, body } = await app.call("PUT", "/sync/trips", [{ name: "Good" }, { name: "Berlin", trains }], OWNER);
    assert.equal(status, 400);
    if (trains[0]?.trainNumber) assert.equal(body.error, "The train ICE 585 in the trip Berlin cannot be imported: departureStationName is required.");
    assert.deepEqual(app.snapshot(), before);
  });
}
