// A flight saved under two PNRs has one time: correcting one saved flight corrects the other.
import assert from "node:assert/strict";
import { sqliteTest, openApp, OWNER, CO_EDITOR, STRANGER, TRIP_A, TRIP_B } from "./sqliteD1.js";

const flight = (name, pnr, extra = {}) => {
  const body = {
    flightNumber: "LX 794", airline: "Swiss", pnr, passengerNames: [name],
    departureAirportName: "Palma", departureAirportCode: "PMI", departureScheduledLocal: "2026-06-18T14:20", departureTimezone: "Europe/Madrid",
    arrivalAirportName: "Zurich", arrivalAirportCode: "ZRH", arrivalScheduledLocal: "2026-06-18T16:35", arrivalTimezone: "Europe/Zurich", ...extra
  };
  return { departureScheduled: body.departureScheduledLocal, arrivalScheduled: body.arrivalScheduledLocal, ...body };
};
const LATER = { departureScheduledLocal: "2026-06-18T15:20", arrivalScheduledLocal: "2026-06-18T17:35" };

// Saves Anna's flight and Ben's, edits Ben's, and returns Anna's as it is then.
async function annaAfter(edit, { anna = {}, ben = {}, trip = TRIP_A, editor = OWNER } = {}) {
  const { call, db } = await openApp();
  const hers = (await call("POST", `/trips/${trip}/flights`, flight("Anna", "DDD", anna))).body;
  const his = (await call("POST", `/trips/${TRIP_A}/flights`, flight("Ben", "OOO", ben))).body;
  const saved = await call("PATCH", `/trips/${TRIP_A}/flights/${his.id}`, { ...flight("Ben", "OOO", { ...ben, ...edit }), seen: flight("Ben", "OOO", ben) }, editor);
  assert.equal(saved.status, 200);
  const row = (await call("GET", `/trips/${trip}/flights`)).body.items.find(({ id }) => id === hers.id);
  assert.deepEqual([row.pnr, row.passenger_names], ["DDD", ["Anna"]]); // her booking stays hers
  return { ...row, times: [row.departure_scheduled_local, row.arrival_scheduled_local].map((time) => time?.slice(5)), db };
}
const OLD = ["06-18T14:20", "06-18T16:35"];
const NEW = ["06-18T15:20", "06-18T17:35"];

sqliteTest("a new time reaches the other booking, however the number is written, in every shared Trip", async () => {
  const row = await annaAfter(LATER);
  assert.deepEqual(row.times, NEW);
  assert.equal(row.departure_scheduled, new Date(LATER.departureScheduledLocal).toISOString()); // as the server reads it
  assert.deepEqual((await annaAfter(LATER, { anna: { flightNumber: "LX794" } })).times, NEW);
  assert.deepEqual((await annaAfter(LATER, { trip: TRIP_B, editor: CO_EDITOR })).times, NEW);
});

sqliteTest("a delay past midnight is still the same flight", async () => {
  const late = { departureScheduledLocal: "2026-06-18T23:30", arrivalScheduledLocal: "2026-06-19T01:45" };
  const row = await annaAfter({ departureScheduledLocal: "2026-06-19T00:20", arrivalScheduledLocal: "2026-06-19T02:35" }, { anna: late, ben: late });
  assert.deepEqual(row.times, ["06-19T00:20", "06-19T02:35"]);
});

for (const [name, edit] of [
  ["number", { ...LATER, flightNumber: "OS 796" }],
  ["airport", { ...LATER, arrivalAirportCode: "GRZ" }],
  ["day", { departureScheduledLocal: "2026-06-19T14:20", arrivalScheduledLocal: "2026-06-19T16:35" }]
]) {
  sqliteTest(`another ${name} moves only the edited Passengers to another flight`, async () => {
    const row = await annaAfter(edit);
    assert.deepEqual([row.flight_number, row.arrival_airport_code, row.times], ["LX 794", "ZRH", OLD]);
  });
}

sqliteTest("only what was changed is corrected, so an old or missing time never replaces a newer one", async () => {
  assert.deepEqual((await annaAfter({ pnr: "NEW", airline: "Swiss Airlines" }, { anna: LATER })).times, NEW);
  const row = await annaAfter({ airline: "Swiss Airlines" }, { ben: { arrivalScheduledLocal: null } });
  assert.deepEqual([row.airline, row.times], ["Swiss Airlines", OLD]);
});

sqliteTest("an edit from a screen that is out of date changes only what was typed, and an older app only its own flight", async () => {
  const { call } = await openApp();
  const add = async (name, pnr) => (await call("POST", `/trips/${TRIP_A}/flights`, flight(name, pnr))).body.id;
  const [hers, his] = [await add("Anna", "DDD"), await add("Ben", "OOO")];
  const rows = async () => (await call("GET", `/trips/${TRIP_A}/flights`)).body.items.map((row) => [row.pnr, row.departure_scheduled_local.slice(5), row.arrival_scheduled_local.slice(5)]).sort();
  await call("PATCH", `/trips/${TRIP_A}/flights/${hers}`, { ...flight("Anna", "DDD", LATER), seen: flight("Anna", "DDD") });
  await call("PATCH", `/trips/${TRIP_A}/flights/${his}`, { ...flight("Ben", "NEW"), seen: flight("Ben", "OOO") }); // still shows 14:20
  assert.deepEqual(await rows(), [["DDD", ...NEW], ["NEW", ...NEW]]);
  await call("PATCH", `/trips/${TRIP_A}/flights/${his}`, flight("Ben", "NEW")); // does not say what it showed
  assert.deepEqual(await rows(), [["DDD", ...NEW], ["NEW", ...OLD]]);
});

sqliteTest("emptying a detail empties it in that booking only", async () => {
  const row = await annaAfter({ airline: null, arrivalAirportName: null, arrivalScheduledLocal: null });
  assert.deepEqual([row.airline, row.arrival_airport_name, row.times], ["Swiss", "Zurich", OLD]);
});

sqliteTest("without airports, only a flight at the same time is the same flight", async () => {
  const none = { departureAirportCode: null, arrivalAirportCode: null };
  assert.deepEqual((await annaAfter(LATER, { anna: none, ben: none })).times, NEW);
  const evening = { ...none, departureScheduledLocal: "2026-06-18T20:00", arrivalScheduledLocal: "2026-06-18T22:00" };
  assert.deepEqual((await annaAfter(LATER, { anna: evening, ben: none })).times, ["06-18T20:00", "06-18T22:00"]);
});

sqliteTest("a Trip the User may not edit is never touched, and a failed save changes nothing", async (t) => {
  t.mock.method(console, "error", () => {});
  const { call, db, snapshot, failOnInsert } = await openApp();
  const theirs = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  db.prepare("INSERT INTO trips (id, owner_user_id, name) VALUES (?, ?, 'Theirs')").run(theirs, STRANGER);
  await call("POST", `/trips/${theirs}/flights`, flight("Stranger", "SSS"), STRANGER);
  const his = (await call("POST", `/trips/${TRIP_A}/flights`, flight("Ben", "OOO"))).body;
  await call("PATCH", `/trips/${TRIP_A}/flights/${his.id}`, { ...flight("Ben", "OOO", LATER), seen: flight("Ben", "OOO") });
  const [row] = (await call("GET", `/trips/${theirs}/flights`, undefined, STRANGER)).body.items;
  assert.equal(row.departure_scheduled_local, "2026-06-18T14:20");
  const before = snapshot();
  failOnInsert("flight_passengers");
  assert.equal((await call("PATCH", `/trips/${TRIP_A}/flights/${his.id}`, { ...flight("Ben", "OOO"), seen: flight("Ben", "OOO", LATER) })).status, 500);
  assert.deepEqual(snapshot(), before);
});
