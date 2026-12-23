// `npm run seed:demo` on the real schema, read back through the API as the app does.
import assert from "node:assert/strict";
import fs from "node:fs";
import { openApp, OWNER, sqliteTest } from "./sqliteD1.js";

const SQL = fs.readFileSync(new URL("../src/cli/seed-demo.sql", import.meta.url), "utf8");
const LAST = SQL.slice(SQL.lastIndexOf("\nSELECT CASE"));
const day = (from) => new Date(Date.now() + from * 86400000).toISOString().slice(0, 10);

async function seeded() {
  const app = await openApp();
  app.db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(OWNER);
  app.db.exec(SQL);
  return app;
}

sqliteTest("the demo trips open in the app, with who is on what", async () => {
  const { call, db } = await seeded();
  assert.match(db.prepare(LAST).get().demo, /^Added three/);
  const trips = (await call("GET", "/trips")).body.items;
  const zurich = trips.find(({ name }) => name === "Long weekend in Zurich");
  assert.deepEqual([zurich.start_date, zurich.end_date], [day(10), day(14)]);
  const list = async (kind, trip = zurich) => (await call("GET", `/trips/${trip.id}/${kind}`)).body.items;
  const who = (rows) => Object.fromEntries(rows.map((row) => [row.flight_number || row.train_number || row.hotel_name, row.passenger_names.join(" ")]));
  assert.deepEqual(who(await list("flights")), { "LX 1071": "Anna Ben", "LX 1055": "Clara", "LX 1056": "Clara", "LX 1076": "Anna Ben" });
  assert.deepEqual(who(await list("hotels")), { "Hotel Limmat": "Anna Ben", "Pension Alpenblick": "Clara" });
  assert.deepEqual((await list("passengers")).map(({ name }) => name), ["Anna", "Ben", "Clara"]);
  assert.deepEqual(who(await list("trains", trips.find(({ name }) => name === "By train to Paris"))), { "ICE 9554": "Anna Ben", "ICE 9553": "Anna Ben" });
  assert.deepEqual(who(await list("hotels", trips.find(({ name }) => name === "A week in Palma"))), { "Casa del Mar": "Anna Ben Clara" });
});

sqliteTest("a second run puts the demo trips back, and leaves other trips and names alone", async () => {
  const { call, db, snapshot } = await seeded();
  const stable = () => JSON.stringify(snapshot(), (key, value) => (/_at$/.test(key) ? undefined : value));
  const before = stable();
  const demo = db.prepare("SELECT id FROM flight_records LIMIT 1").get().id;
  const trip = db.prepare("SELECT trip_id FROM flight_records WHERE id = ?").get(demo).trip_id;
  assert.equal((await call("DELETE", `/trips/${trip}/flights/${demo}`)).status < 300, true);
  const mine = (await call("POST", "/trips", { name: "Mine" })).body.id;
  assert.equal((await call("POST", `/trips/${mine}/merge`, { sourceTripId: trip })).status, 200); // moves what is left of it
  db.exec(SQL);
  assert.equal((await call("DELETE", `/trips/${mine}`)).status < 300, true); // still there
  assert.equal(stable(), before);
});

sqliteTest("without an admin nothing is added, and it says what to do", async () => {
  const { db, snapshot } = await openApp();
  const before = snapshot();
  db.exec(SQL);
  assert.deepEqual(snapshot(), before);
  assert.match(db.prepare(LAST).get().demo, /make your user first/);
});
