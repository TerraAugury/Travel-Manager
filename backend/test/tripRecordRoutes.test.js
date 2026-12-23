import assert from "node:assert/strict";
import { sqliteTest, openApp as openPlainApp, CO_EDITOR, OWNER, STRANGER, TRIP_A, TRIP_B } from "./sqliteD1.js";

const KINDS = [
  {
    kind: "flights",
    label: "Flight",
    body: {
      flightNumber: "LH438", pnr: "ABC123",
      departureScheduledLocal: "2026-03-01T09:00", departureTimezone: "Europe/Berlin"
    },
    change: { flightNumber: "BA117" },
    expected: {
      flight_number: "LH438", airline: null, pnr: "ABC123",
      departure_airport_name: null, departure_airport_code: null, departure_scheduled: null,
      departure_scheduled_local: "2026-03-01T09:00", departure_timezone: "Europe/Berlin",
      arrival_airport_name: null, arrival_airport_code: null, arrival_scheduled: null,
      arrival_scheduled_local: null, arrival_timezone: null
    },
    changed: { flight_number: "BA117" }
  },
  {
    kind: "hotels",
    label: "Hotel",
    body: {
      hotelName: "Hilton", confirmationId: "H1", checkInDate: "2026-03-01",
      checkOutDate: "2026-03-04", paxCount: 2, paymentType: "prepaid"
    },
    change: { hotelName: "Marriott" },
    expected: {
      hotel_name: "Hilton", confirmation_id: "H1", check_in_date: "2026-03-01",
      check_out_date: "2026-03-04", pax_count: 2, payment_type: "prepaid"
    },
    changed: { hotel_name: "Marriott" }
  },
  {
    kind: "trains",
    label: "Train",
    body: {
      trainNumber: "ICE 585", operator: "DB", bookingReference: "R1", providerTripIds: "a\nb",
      departureStationName: "Hamburg Hbf", departureCountry: "DE", departureLatitude: 53.55, departureLongitude: 10.01,
      departureTimezone: "Europe/Berlin", departureScheduledLocal: "2026-03-01T09:01",
      arrivalStationName: "Paris Est", arrivalCountry: "FR"
    },
    change: { trainNumber: "ICE 787" },
    expected: {
      train_number: "ICE 585", operator: "DB", booking_reference: "R1", provider_trip_ids: "a\nb",
      departure_station_name: "Hamburg Hbf", departure_country: "DE", departure_latitude: 53.55, departure_longitude: 10.01,
      departure_timezone: "Europe/Berlin", departure_scheduled_local: "2026-03-01T09:01",
      arrival_station_name: "Paris Est", arrival_country: "FR", arrival_latitude: null, arrival_longitude: null,
      arrival_timezone: "Europe/Paris", arrival_scheduled_local: null, live_json: null, live_at: null
    },
    changed: { train_number: "ICE 787" }
  }
];

// Trains are added several at a time: here, one.
async function openApp() {
  const app = await openPlainApp();
  const call = async (method, path, body, userId) => {
    if (method !== "POST" || !path.endsWith("/trains")) return app.call(method, path, body, userId);
    const res = await app.call(method, path, { trains: [body] }, userId);
    return res.body?.items ? { ...res, body: res.body.items[0] } : res;
  };
  return { ...app, call };
}

for (const { kind, label, body, change, expected, changed } of KINDS) {
  const path = (tripId, id) => `/trips/${tripId}/${kind}${id ? `/${id}` : ""}`;
  const withNames = (...passengerNames) => ({ ...body, passengerNames });
  const pickerNames = async (app, tripId = TRIP_A) =>
    (await app.call("GET", `/trips/${tripId}/passengers`)).body.items.map((p) => p.name);

  sqliteTest(`POST ${kind} lets a co-editor add a record with its Passengers`, async () => {
    const app = await openApp();
    const res = await app.call("POST", path(TRIP_A), withNames("Alice", "Bob"), CO_EDITOR);
    assert.equal(res.status, 201);
    const { id, created_at, updated_at, ...rest } = res.body;
    assert.ok(id && created_at && updated_at);
    assert.deepEqual(rest, {
      trip_id: TRIP_A, created_by_user_id: CO_EDITOR, ...expected, passenger_names: ["Alice", "Bob"]
    });
    const listed = await app.call("GET", path(TRIP_A));
    assert.deepEqual(listed.body.items, [res.body]);
    assert.deepEqual(await pickerNames(app), ["Alice", "Bob"]);
  });

  sqliteTest(`POST ${kind} matches Passengers regardless of case and takes the new spelling`, async () => {
    const app = await openApp();
    await app.call("POST", path(TRIP_A), withNames("Alice"));
    const res = await app.call("POST", path(TRIP_B), withNames("ALICE"));
    assert.deepEqual(res.body.passenger_names, ["ALICE"]);
    assert.deepEqual(app.snapshot().passengers.map((p) => p.name), ["ALICE"]);
    assert.deepEqual(await pickerNames(app), ["ALICE"]);
  });

  sqliteTest(`PATCH ${kind} rewrites the record and replaces its Passengers`, async () => {
    const app = await openApp();
    const created = (await app.call("POST", path(TRIP_A), withNames("Alice", "Bob"))).body;
    const res = await app.call("PATCH", path(TRIP_A, created.id), { ...withNames("bob", "Carol"), ...change }, CO_EDITOR);
    assert.equal(res.status, 200);
    assert.deepEqual(
      { ...res.body, updated_at: null },
      { ...created, ...changed, updated_at: null, passenger_names: ["bob", "Carol"] }
    );
    const [listed] = (await app.call("GET", path(TRIP_A))).body.items;
    assert.deepEqual(listed.passenger_names, ["bob", "Carol"]);
  });

  sqliteTest(`DELETE ${kind} removes the record`, async () => {
    const app = await openApp();
    const { id } = (await app.call("POST", path(TRIP_A), withNames("Alice"))).body;
    assert.equal((await app.call("DELETE", path(TRIP_A, id), null, CO_EDITOR)).status, 204);
    assert.deepEqual((await app.call("GET", path(TRIP_A))).body.items, []);
    const again = await app.call("DELETE", path(TRIP_A, id));
    assert.deepEqual(again, { status: 404, body: { error: `${label} not found.` } });
  });

  for (const method of ["PATCH", "DELETE"]) {
    sqliteTest(`${method} ${kind} through the wrong Trip changes nothing`, async () => {
      const app = await openApp();
      const { id } = (await app.call("POST", path(TRIP_A), withNames("Alice"))).body;
      const before = app.snapshot();
      const res = await app.call(method, path(TRIP_B, id), method === "PATCH" ? { ...withNames("Bob"), ...change } : null);
      assert.deepEqual(res, { status: 404, body: { error: `${label} not found.` } });
      assert.deepEqual(app.snapshot(), before);
    });
  }

  sqliteTest(`${kind} writes by a User without a Share change nothing`, async () => {
    const app = await openApp();
    const { id } = (await app.call("POST", path(TRIP_A), withNames("Alice"))).body;
    const before = app.snapshot();
    const post = await app.call("POST", path(TRIP_A), withNames("Bob"), STRANGER);
    assert.deepEqual(post, { status: 404, body: { error: "Trip not found." } });
    for (const method of ["PATCH", "DELETE"]) {
      const res = await app.call(method, path(TRIP_A, id), method === "PATCH" ? withNames("Bob") : null, STRANGER);
      assert.deepEqual(res, { status: 404, body: { error: `${label} not found.` } });
    }
    assert.deepEqual(app.snapshot(), before);
  });

  for (const method of ["POST", "PATCH"]) {
    sqliteTest(`${method} ${kind} failing part-way changes nothing`, async (t) => {
      t.mock.method(console, "error", () => {});
      const app = await openApp();
      const { id } = (await app.call("POST", path(TRIP_A), withNames("Alice"))).body;
      const before = app.snapshot();
      app.failOnInsert(`${kind.slice(0, -1)}_passengers`);
      const res = await app.call(method, path(TRIP_A, method === "PATCH" && id), { ...withNames("Bob"), ...change });
      assert.equal(res.status, 500);
      assert.deepEqual(app.snapshot(), before);
    });
  }

  sqliteTest(`a Passenger leaves the Trip with their last record (${kind})`, async () => {
    const app = await openApp();
    const other = KINDS.find((k) => k.kind !== kind);
    const { id } = (await app.call("POST", path(TRIP_A), withNames("Alice", "Bob"))).body;
    await app.call("POST", path(TRIP_B), withNames("Bob"));
    await app.call("POST", `/trips/${TRIP_A}/${other.kind}`, { ...other.body, passengerNames: ["Alice"] });

    await app.call("PATCH", path(TRIP_A, id), withNames("Carol"), OWNER);
    assert.deepEqual(await pickerNames(app), ["Alice", "Carol"]);
    await app.call("DELETE", path(TRIP_A, id));
    assert.deepEqual(await pickerNames(app), ["Alice"]);
    assert.deepEqual(await pickerNames(app, TRIP_B), ["Bob"]);
  });
}
