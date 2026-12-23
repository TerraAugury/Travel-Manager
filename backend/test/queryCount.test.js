// The Free plan of D1 allows 50 queries per request, however many flights a User has.
import assert from "node:assert/strict";
import { sqliteTest, openApp, CO_EDITOR, STRANGER } from "./sqliteD1.js";

const trips = (count) => [{
  name: "Big",
  records: Array.from({ length: count }, (_, i) => ({
    flightDate: "2027-04-01", paxNames: i ? ["bob", "Smith, Anna", "Carl"] : [], route: { flightNumber: `LX${i}` }
  })),
  hotels: Array.from({ length: count }, () => ({
    hotelName: "Hilton", checkInDate: "2027-04-03", checkOutDate: "2027-04-05", paxNames: ["Carl", "bob"]
  }))
}];

sqliteTest("reading and importing 200 records stays far below 50 queries", async () => {
  const { call, queryCount } = await openApp();
  const used = [];
  const counted = async (...args) => { const res = await call(...args); used.push(queryCount()); return res.body; };
  const [{ id }] = (await counted("PUT", "/sync/trips", trips(100))).items;
  assert.equal((await counted("GET", "/sync/trips"))[0].records.length, 100);
  assert.equal((await counted("GET", `/trips/${id}/flights`)).items.length, 100);
  assert.equal((await counted("GET", `/trips/${id}/hotels`)).items.length, 100);
  assert.ok(Math.max(...used) <= 10, `queries: ${used}`);
});

sqliteTest("every list gives each record its own Passengers, sorted by name", async () => {
  const { call } = await openApp();
  const { body } = await call("PUT", "/sync/trips", trips(2));
  const [trip] = body.items;
  const names = [[], ["bob", "Carl", "Smith, Anna"]];
  const byNumber = (list, number) => [...list].sort((a, b) => number(a).localeCompare(number(b)));
  assert.deepEqual(byNumber(trip.records, (r) => r.route.flightNumber).map((r) => r.paxNames), names);
  assert.deepEqual(trip.hotels.map((h) => h.paxNames), [["bob", "Carl"], ["bob", "Carl"]]);
  const flights = await call("GET", `/trips/${trip.id}/flights`);
  assert.deepEqual(byNumber(flights.body.items, (f) => f.flight_number).map((f) => f.passenger_names), names);
  const hotels = await call("GET", `/trips/${trip.id}/hotels`, null, CO_EDITOR);
  assert.deepEqual(hotels.body.items.map((h) => h.passenger_names), [["bob", "Carl"], ["bob", "Carl"]]);
  assert.equal((await call("GET", `/trips/${trip.id}/flights`, null, STRANGER)).status, 404);
});
