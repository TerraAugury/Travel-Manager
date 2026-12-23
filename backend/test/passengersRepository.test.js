// How flight and hotel writes match and link Passengers. Runs on every Node
// version; tripRecordRoutes.test.js checks the same on real SQLite.
import test from "node:test";
import assert from "node:assert/strict";
import { buildTripRecordWrites, FLIGHT, HOTEL } from "../src/repositories/tripRecordWrites.js";

function setup(kind, { access = true } = {}) {
  const calls = [];
  const writes = buildTripRecordWrites({
    tripSharesRepository: { hasAccess: async () => access },
    pool: {
      // The only record is r1, in Trip t1.
      query: async (_sql, [id, tripId]) => ({ rows: id === "r1" && tripId === "t1" ? [{ 1: 1 }] : [] }),
      async batch(statements) {
        calls.push(...statements);
        return statements.map(() => ({ rows: [{ id: "r1" }], rowCount: 1 }));
      }
    }
  }, kind);
  return { writes, calls };
}

for (const kind of [FLIGHT, HOTEL]) {
  const input = { id: "r1", tripId: "t1", userId: "u1", passengerNames: ["Alice", "Bob"] };

  test(`${kind.table}: create upserts one row per name and links with conflict guards`, async () => {
    const { writes, calls } = setup(kind);
    const row = await writes.create(input);
    assert.deepEqual(row.passenger_names, ["Alice", "Bob"]);
    const upserts = calls.filter((c) => /INSERT INTO passengers/.test(c.sql));
    assert.deepEqual(upserts.map((c) => c.params[1]), ["Alice", "Bob"]);
    for (const c of upserts) assert.match(c.sql, /ON CONFLICT\(name COLLATE NOCASE\)/);
    for (const table of ["trip_passengers", kind.linkTable]) {
      const links = calls.filter((c) => c.sql.includes(`INSERT INTO ${table} `));
      assert.deepEqual(links.map((c) => c.params[1]), ["Alice", "Bob"]);
      for (const c of links) assert.match(c.sql, /ON CONFLICT DO NOTHING/);
    }
  });

  test(`${kind.table}: update deletes the old links before inserting`, async () => {
    const { writes, calls } = setup(kind);
    await writes.update(input);
    const at = (text) => calls.findIndex((c) => c.sql.includes(text));
    assert.ok(at(`DELETE FROM ${kind.linkTable} `) >= 0);
    assert.ok(at(`DELETE FROM ${kind.linkTable} `) < at(`INSERT INTO ${kind.linkTable} `));
  });

  test(`${kind.table}: the wrong Trip writes nothing`, async () => {
    const { writes, calls } = setup(kind);
    assert.equal(await writes.update({ ...input, tripId: "t2" }), null);
    assert.equal(await writes.remove({ ...input, tripId: "t2" }), false);
    assert.equal(calls.length, 0);
  });

  test(`${kind.table}: a User who may not co-edit the Trip writes nothing`, async () => {
    const { writes, calls } = setup(kind, { access: false });
    assert.equal(await writes.create(input), null);
    assert.equal(await writes.update(input), null);
    assert.equal(await writes.remove(input), false);
    assert.equal(calls.length, 0);
  });
}
