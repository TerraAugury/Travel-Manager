import test from "node:test";
import assert from "node:assert/strict";
import { buildHotelsRepository } from "../src/repositories/hotelsRepository.js";

test("create hotel checks shared access then inserts", async () => {
  const calls = [];
  const accessCalls = [];
  const repo = buildHotelsRepository({
    tripSharesRepository: {
      async hasAccess(userId, tripId) {
        accessCalls.push([userId, tripId]);
        return true;
      }
    },
    pool: {
      async batch(statements) {
        calls.push(...statements);
        return [{ rows: [{ id: "hotel-1" }], rowCount: 1 }];
      }
    }
  });

  const row = await repo.create({
    tripId: "trip-1",
    userId: "user-1",
    passengerNames: [],
    hotelName: "Hilton",
    confirmationId: "H-ABC",
    checkInDate: "2026-03-01",
    checkOutDate: "2026-03-04",
    paxCount: 2,
    paymentType: "prepaid"
  });

  assert.equal(row.id, "hotel-1");
  assert.deepEqual(accessCalls[0], ["user-1", "trip-1"]);
  assert.match(calls[0].sql, /INSERT INTO hotel_records/);
  assert.equal(calls[0].params[1], "trip-1");
  assert.equal(calls[0].params[2], "user-1");
});

test("remove hotel checks access by trip before delete", async () => {
  const calls = [];
  const accessCalls = [];
  const repo = buildHotelsRepository({
    tripSharesRepository: {
      async hasAccess(userId, tripId) {
        accessCalls.push([userId, tripId]);
        return true;
      }
    },
    pool: {
      async query(text, params) {
        calls.push({ sql: text, params });
        return { rows: [{ 1: 1 }], rowCount: 1 };
      },
      async batch(statements) {
        calls.push(...statements);
        return [{ rows: [], rowCount: 1 }];
      }
    }
  });

  const removed = await repo.remove({ id: "h1", tripId: "trip-1", userId: "u1" });
  assert.equal(removed, true);
  assert.match(calls[0].sql, /SELECT \* FROM hotel_records WHERE id = \$1 AND trip_id = \$2/);
  assert.deepEqual(calls[0].params, ["h1", "trip-1"]);
  assert.deepEqual(accessCalls[0], ["u1", "trip-1"]);
  assert.match(calls[1].sql, /DELETE FROM hotel_records/);
  assert.deepEqual(calls[1].params, ["h1", "trip-1"]);
});

test("update hotel checks access by trip before update", async () => {
  const calls = [];
  const accessCalls = [];
  const repo = buildHotelsRepository({
    tripSharesRepository: {
      async hasAccess(userId, tripId) {
        accessCalls.push([userId, tripId]);
        return true;
      }
    },
    pool: {
      async query(text, params) {
        calls.push({ sql: text, params });
        return { rows: [{ 1: 1 }], rowCount: 1 };
      },
      async batch(statements) {
        calls.push(...statements);
        return [{ rows: [{ id: "h-updated", trip_id: "trip-1" }], rowCount: 1 }];
      }
    }
  });

  const row = await repo.update({
    id: "h1",
    tripId: "trip-1",
    userId: "u1",
    passengerNames: [],
    hotelName: "Marriott",
    confirmationId: "C-123",
    checkInDate: "2026-04-01",
    checkOutDate: "2026-04-03",
    paxCount: 2,
    paymentType: "prepaid"
  });

  assert.equal(row.id, "h-updated");
  assert.match(calls[0].sql, /SELECT \* FROM hotel_records WHERE id = \$1 AND trip_id = \$2/);
  assert.deepEqual(calls[0].params, ["h1", "trip-1"]);
  assert.deepEqual(accessCalls[0], ["u1", "trip-1"]);
  assert.match(calls[1].sql, /UPDATE hotel_records/);
  assert.deepEqual(calls[1].params.slice(0, 3), ["h1", "trip-1", "Marriott"]);
});

test("listAccessible returns owned and shared trips", async () => {
  const calls = [];
  const repo = buildHotelsRepository({
    tripSharesRepository: { async hasAccess() { return true; } },
    pool: {
      async query(text, params) {
        calls.push({ text, params });
        return { rows: [{ id: "h1" }], rowCount: 1 };
      }
    }
  });

  const rows = await repo.listAccessible("owner-1");
  assert.equal(rows.length, 1);
  assert.match(calls[0].text, /trip_shares/);
  assert.deepEqual(calls[0].params, ["owner-1"]);
});

test("listAccessibleNames returns unique hotel names for accessible trips", async () => {
  const repo = buildHotelsRepository({
    tripSharesRepository: { async hasAccess() { return true; } },
    pool: {
      async query(text, params) {
        assert.match(text, /GROUP BY LOWER\(TRIM\(hr\.hotel_name\)\)/);
        assert.deepEqual(params, ["owner-1"]);
        return { rows: [{ hotel_name: "Hilton" }, { hotel_name: "Marriott" }], rowCount: 2 };
      }
    }
  });

  const names = await repo.listAccessibleNames("owner-1");
  assert.deepEqual(names, ["Hilton", "Marriott"]);
});
