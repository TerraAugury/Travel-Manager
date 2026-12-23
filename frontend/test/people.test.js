import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { PERSON_COLOURS, passengerChip, personColour, setPeople } from "../src/people.js";
import { el, server } from "./fakeApp.js";
import { signedInDevice, signOut } from "./fakeDevice.js";

const at = (second, id, ...paxNames) => ({ id, createdAt: `2026-01-01 08:00:${String(second).padStart(2, "0")}`, paxNames });
const trip = (records, hotels = []) => ({ id: "t", records, hotels });
const colours = (...names) => names.map(personColour);
afterEach(() => setPeople([]));

test("colours follow the order in which records were created, not the order of the Trips", () => {
  setPeople([trip([at(30, "c", "Clara")]), trip([at(20, "b", "Ben", "Anna")], [at(10, "h", "David")])]);
  assert.deepEqual(colours("David", "Ben", "Anna", "Clara"), [1, 2, 3, 4].map((n) => `var(--person-${n})`));
});

test("adding a flight changes nobody's colour, even in an earlier Trip or for a new Passenger", () => {
  // One import creates all its records in the same second.
  const imported = [trip([at(5, "r2", "Ben")]), trip([at(5, "r1", "Anna")]), trip([at(5, "r3", "Clara")])];
  setPeople(imported);
  const before = colours("Anna", "Ben", "Clara");
  setPeople([trip([at(40, "a0", "Aaron", "Clara")]), ...imported.reverse()]);
  assert.deepEqual(colours("Anna", "Ben", "Clara"), before);
  assert.equal(personColour("Aaron"), "var(--person-4)");
});

test("after the last colour the first one is used again", () => {
  const names = Array.from({ length: PERSON_COLOURS + 1 }, (_, i) => `P${i}`);
  setPeople([trip(names.map((name, i) => at(i, name, name)))]);
  assert.equal(new Set(colours(...names)).size, PERSON_COLOURS);
  assert.equal(personColour(names.at(-1)), personColour(names[0]));
});

test("an unknown name is grey, and a chip escapes the name", () => {
  assert.equal(personColour("Nobody"), "var(--text-secondary)");
  assert.equal(passengerChip('<b>"A"'), '<span style="--person:var(--text-secondary)" class="passenger-chip">&lt;b&gt;&quot;A&quot;</span>');
});

test("a flight card shows its Passenger in their colour, until the User signs out", async () => {
  await signedInDevice();
  assert.ok(el("trip-events-list").innerHTML.includes(passengerChip("Alice")));
  assert.equal(personColour("Alice"), "var(--person-1)");
  server.trips = [];
  await signOut();
  assert.equal(personColour("Alice"), "var(--text-secondary)");
});
