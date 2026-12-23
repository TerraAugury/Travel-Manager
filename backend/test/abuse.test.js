// What a signed-in User, or a mistake, must not be able to do.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { sqliteTest, openApp, CO_EDITOR, OWNER, TRIP_A } from "./sqliteD1.js";

const HOTEL = { hotelName: "Hilton", checkInDate: "2027-02-01", checkOutDate: "2027-02-04", paxCount: 1, paymentType: "prepaid", passengerNames: ["Anna"] };
const TRAIN = { trainNumber: "ICE 1", departureStationName: "A", departureCountry: "DE", departureLatitude: 53.5, departureLongitude: 10, departureTimezone: "Europe/Berlin", departureScheduledLocal: "2027-02-01T10:00", arrivalStationName: "B", arrivalCountry: "DE", arrivalLatitude: 48.1, arrivalLongitude: 11.5, arrivalTimezone: "Europe/Berlin", arrivalScheduledLocal: "2027-02-01T14:00", passengerNames: ["Anna"] };

sqliteTest("a day that does not exist is refused, as it would break the list of the Trip", async () => {
  const { call } = await openApp();
  for (const checkOutDate of ["2027-02-31", "2027-13-45", "9999-99-99"]) assert.equal((await call("POST", `/trips/${TRIP_A}/hotels`, { ...HOTEL, checkOutDate })).status, 400);
  assert.equal((await call("PATCH", `/trips/${TRIP_A}`, { endDate: "2027-02-30" })).status, 400);
  assert.equal((await call("POST", `/trips/${TRIP_A}/hotels`, { ...HOTEL, checkInDate: "2028-02-29", checkOutDate: "2028-03-01" })).status, 201);
});

sqliteTest("an import leaves out what is not a day", async () => {
  const { call } = await openApp();
  await call("PUT", "/sync/trips", [{ name: "T", hotels: [{ hotelName: "H", checkInDate: "2027-02-01", checkOutDate: "2027-13-45" }] }]);
  assert.equal((await call("GET", "/sync/trips")).body[0].hotels[0].checkOutDate, "2027-02-01");
});

sqliteTest("hotel guests follow the rules of other Passengers, and there are at most 50", async () => {
  const { call } = await openApp();
  for (const name of ["<img src=x>", "x".repeat(81)]) assert.equal((await call("POST", `/trips/${TRIP_A}/hotels`, { ...HOTEL, passengerNames: [name] })).status, 400);
  const many = Array.from({ length: 60 }, (_, i) => `Guest ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`);
  assert.equal((await call("POST", `/trips/${TRIP_A}/hotels`, { ...HOTEL, passengerNames: many })).body.passenger_names.length, 50);
});

sqliteTest("one train cannot ask Transitous hundreds of times, and refreshing has a limit", async () => {
  let asked = 0;
  const { call, db } = await openApp({ env: { TRANSITOUS_CONTACT: "x@example.com" }, fetchFn: async () => { asked += 1; return new Response("null", { status: 404 }); } });
  assert.equal((await call("POST", `/trips/${TRIP_A}/trains`, { trains: [{ ...TRAIN, providerTripIds: "a\nb\nc\nd\ne\nf\ng\nh\ni" }] })).status, 400);
  const [{ id }] = (await call("POST", `/trips/${TRIP_A}/trains`, { trains: [{ ...TRAIN, providerTripIds: "a" }] })).body.items ?? (await call("GET", `/trips/${TRIP_A}/trains`)).body.items;
  let last;
  for (let i = 0; i < 61; i += 1) { db.exec("UPDATE train_records SET live_at = 0"); last = await call("POST", `/trips/${TRIP_A}/trains/${id}/live`); }
  assert.equal(last.status, 429);
  assert.ok(asked <= 60 * 3, String(asked));
});

sqliteTest("flight lookups have a limit for each User, as each one costs", async (t) => {
  let paid = 0;
  t.mock.method(globalThis, "fetch", async () => { paid += 1; return Response.json([{ number: "LH1" }]); });
  const { call } = await openApp({ env: { AERODATABOX_API_KEY: "k" } });
  for (let i = 0; i < 60; i += 1) assert.equal((await call("GET", `/flights/lookup?fn=LH${i}`)).status, 200);
  assert.equal((await call("GET", "/flights/lookup?fn=LH1")).status, 429);
  assert.equal((await call("GET", "/flights/lookup?fn=LH1", undefined, CO_EDITOR)).status, 200);
  assert.equal(paid, 61);
});

sqliteTest("sharing says which Trip, or null for all of them", async () => {
  const { call, db } = await openApp();
  db.exec("DELETE FROM trip_shares");
  const email = `${CO_EDITOR}@example.com`;
  for (const body of [{ email }, { email, trip_id: TRIP_A }, { email, tripId: "x" }]) assert.equal((await call("POST", "/trips/shares", body)).status, 400);
  assert.equal((await call("POST", "/trips/shares", { email, tripId: null })).status, 201);
});

sqliteTest("a body that is not JSON is the sender's mistake, and is not logged: it may hold a password", async (t) => {
  const log = t.mock.method(console, "error", () => {});
  const { raw } = await openApp();
  assert.equal((await raw("/api/auth/login", { method: "POST", body: '{"password":hunter2}' })).status, 400);
  assert.equal(log.mock.callCount(), 0);
});

sqliteTest("a session ends at its time, and making the admin anew ends the old ones", async () => {
  const { db, raw } = await openApp();
  const { hashAuthToken } = await import("../src/security/tokens.js");
  const add = (id, token, expires) => db.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)").run(id, OWNER, hashAuthToken(token), expires);
  const me = async (token) => (await raw("/api/auth/me", { headers: { authorization: `Bearer ${token}` } })).status;
  add("old", "old-token", new Date(Date.now() - 60_000).toISOString());
  add("new", "new-token", new Date(Date.now() + 60_000).toISOString());
  db.prepare("UPDATE users SET email = 'admin@example.com' WHERE id = ?").run(OWNER);
  assert.deepEqual([await me("old-token"), await me("new-token")], [401, 200]);
  const script = fileURLToPath(new URL("../src/cli/seed-admin.js", import.meta.url));
  db.exec(spawnSync(process.execPath, [script], { env: { ...process.env, ADMIN_EMAIL: "admin@example.com", ADMIN_PASSWORD: "a new password " }, encoding: "utf8" }).stdout);
  assert.equal(await me("new-token"), 401);
});

sqliteTest("a flight on a day that does not exist is refused, as it would falsify the day count", async () => {
  const { call } = await openApp();
  for (const departureScheduledLocal of ["2026-02-30T08:00", "2026-02-99T08:00", "2026-02-01T25:00"]) assert.equal((await call("POST", `/trips/${TRIP_A}/flights`, { flightNumber: "LH1", departureScheduledLocal })).status, 400);
  const record = (local) => ({ flightDate: "2026-02-01", paxNames: ["Anna"], route: { flightNumber: "LH1", departure: { iata: "FRA", scheduledLocal: local }, arrival: { iata: "LHR", scheduledLocal: local } } });
  await call("PUT", "/sync/trips", [{ name: "T", records: [record("2026-02-99T08:00")] }]);
  const [{ route }] = (await call("GET", "/sync/trips")).body[0].records;
  assert.deepEqual([route.departure.scheduledLocal, route.arrival.scheduledLocal], ["2026-02-01T00:00", null]);
});

sqliteTest("all Trips are shared with someone once, so one removal ends it", async () => {
  const { call, db } = await openApp();
  db.exec("DELETE FROM trip_shares");
  const share = () => call("POST", "/trips/shares", { email: `${CO_EDITOR}@example.com`, tripId: null });
  const { body } = await share();
  assert.equal((await share()).status, 409);
  await call("DELETE", `/trips/shares/${body.id}`);
  assert.equal((await call("GET", `/trips/${TRIP_A}`, undefined, CO_EDITOR)).status, 404);
});

sqliteTest("no answer may be kept by a browser or a server in between", async () => {
  const { raw } = await openApp();
  for (const path of ["/api/health", "/api/trips"]) assert.equal((await raw(path)).headers.get("cache-control"), "no-store");
});
