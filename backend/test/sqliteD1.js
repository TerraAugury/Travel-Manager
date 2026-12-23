// A D1 stand-in on real SQLite, with the real migrations. node:sqlite needs
// Node 22: on older versions `sqliteTest` skips.
import test from "node:test";
import fs from "node:fs";

const sqlite = await import("node:sqlite").catch(() => null);
const MIGRATIONS = new URL("../migrations/", import.meta.url);

export const OWNER = "11111111-1111-4111-8111-111111111111";
export const CO_EDITOR = "22222222-2222-4222-8222-222222222222";
export const STRANGER = "33333333-3333-4333-8333-333333333333";
export const TRIP_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const TRIP_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export function sqliteTest(name, fn) {
  test(name, { skip: sqlite ? false : "node:sqlite needs Node 22" }, fn);
}

// The most SELECTs that one UNION joins: node:sqlite allows 500, D1 only 5.
function longestCompound(sql) {
  let longest = 1;
  const open = [1]; // terms so far, per level of parentheses
  for (const [token] of sql.matchAll(/[()]|\b(?:UNION|INTERSECT|EXCEPT)\b/gi)) {
    if (token === "(") open.push(1);
    else if (token === ")") open.pop();
    else longest = Math.max(longest, open[open.length - 1] += 1);
  }
  return longest;
}

function openD1() {
  const db = new sqlite.DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const file of fs.readdirSync(MIGRATIONS).sort()) {
    db.exec(fs.readFileSync(new URL(file, MIGRATIONS), "utf8"));
  }

  function run({ sql, params }) {
    if (longestCompound(sql) > 5) throw new Error("D1 allows 5 terms in a compound SELECT");
    if (params.length > 100) throw new Error("D1 allows 100 bound parameters per query");
    const results = db.prepare(sql).all(...params);
    return { results, meta: { changes: db.prepare("SELECT changes() AS n").get().n } };
  }
  // Like D1, which allows 50 queries per request on the Free plan: a batch counts as one.
  const d1 = {
    queries: 0,
    prepare: (sql) => ({
      bind(...params) {
        const all = async () => { d1.queries += 1; return run({ sql, params }); };
        return { sql, params, all, run: all };
      }
    }),
    async batch(statements) {
      d1.queries += 1;
      db.exec("BEGIN");
      try {
        const results = statements.map(run);
        db.exec("COMMIT");
        return results;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    }
  };
  return { db, d1 };
}

// Owner has Trips A and B, both shared with the co-editor; the stranger has neither.
// env: as set in Cloudflare. fetchFn: for the calls to Transitous.
export async function openApp({ env = {}, fetchFn } = {}) {
  const { buildApp } = await import("../src/app.js");
  const { db, d1 } = openD1();
  const addUser = db.prepare("INSERT INTO users (id, email, display_name, password_hash) VALUES (?, ?, 'U', 'x')");
  for (const id of [OWNER, CO_EDITOR, STRANGER]) addUser.run(id, `${id}@example.com`);
  const addTrip = db.prepare("INSERT INTO trips (id, owner_user_id, name) VALUES (?, ?, 'Trip')");
  for (const id of [TRIP_A, TRIP_B]) addTrip.run(id, OWNER);
  db.prepare("INSERT INTO trip_shares (id, owner_user_id, shared_with_user_id) VALUES ('s', ?, ?)")
    .run(OWNER, CO_EDITOR);

  const app = buildApp({ db: d1, env: { DEV_AUTH_X_USER_ID_FALLBACK: "true", ...env }, fetchFn });
  async function call(method, path, body, userId = OWNER, extraHeaders = {}) {
    d1.queries = 0;
    const res = await app.request(`/api${path}`, {
      method,
      headers: { "x-user-id": userId, "content-type": "application/json", ...extraHeaders },
      body: body && JSON.stringify(body)
    }, { DB: d1, ...env });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }
  const TABLES = [
    "trips", "flight_records", "hotel_records", "train_records", "passengers",
    "trip_passengers", "flight_passengers", "hotel_passengers", "train_passengers"
  ];
  const snapshot = () =>
    Object.fromEntries(TABLES.map((t) => [t, db.prepare(`SELECT * FROM ${t} ORDER BY 1, 2`).all()]));
  // Makes the next write to `table` fail, after the statements before it have run.
  const failOnInsert = (table) =>
    db.exec(`CREATE TRIGGER boom BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'boom'); END`);

  const queryCount = () => d1.queries; // of the last call

  // A request as it is, without the development sign-in.
  const plain = buildApp({ db: d1, env, fetchFn });
  const raw = (path, options) => plain.request(path, options, { DB: d1, ...env });

  return { db, raw, call, snapshot, failOnInsert, queryCount };
}
