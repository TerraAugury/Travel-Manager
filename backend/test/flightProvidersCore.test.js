import test from "node:test";
import assert from "node:assert/strict";
import { lookupAeroDataBox } from "../src/services/flightProviders.js";

test("lookupAeroDataBox returns normalized result", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ([{
        number: "EK202",
        status: "Landed",
        airline: { name: "Emirates" },
        departure: {
          airport: { name: "Dubai Intl", iata: "DXB" },
          scheduledTime: { local: "2026-03-05T06:00:00+04:00", utc: "2026-03-05T02:00:00Z" },
          revisedTime: { local: "2026-03-05T06:15:00+04:00", utc: "2026-03-05T02:15:00Z" },
          predictedTime: { local: "2026-03-05T06:20:00+04:00", utc: "2026-03-05T02:20:00Z" },
          runwayTime: { local: "2026-03-05T06:25:00+04:00", utc: "2026-03-05T02:25:00Z" },
          terminal: "3",
          checkInDesk: "A18",
          gate: "B5"
        },
        arrival: {
          airport: { name: "London Heathrow", iata: "LHR" },
          scheduledTime: { local: "2026-03-05T06:15:00+00:00", utc: "2026-03-05T06:15:00Z" },
          baggageBelt: "7"
        }
      }])
    });
    const result = await lookupAeroDataBox("EK202", "2026-03-05", "testkey");
    assert.equal(result.flight_number, "EK202");
    assert.equal(result.status, "Landed");
    assert.equal(result.airline, "Emirates");
    assert.equal(result.departure_airport_code, "DXB");
    assert.equal(result.departure_airport_name, "Dubai Intl");
    assert.equal(result.departure_scheduled_local, "2026-03-05T06:00");
    assert.equal(result.departure_timezone, null);
    assert.equal(result.arrival_airport_code, "LHR");
    assert.equal(result.arrival_airport_name, "London Heathrow");
    assert.equal(result.arrival_scheduled_local, "2026-03-05T06:15");
    assert.equal(result.arrival_timezone, null);
    assert.equal(result.departure_scheduled, "2026-03-05T06:00:00+04:00");
    assert.equal(result.arrival_scheduled, "2026-03-05T06:15:00+00:00");
    assert.equal(result.scheduledTime, "2026-03-05T06:00:00+04:00");
    assert.equal(result.revisedDepartureTime, "2026-03-05T06:15:00+04:00");
    assert.equal(result.revisedArrivalTime, null);
    assert.equal(result.predictedDepartureTime, "2026-03-05T06:20:00+04:00");
    assert.equal(result.predictedArrivalTime, null);
    assert.equal(result.runwayDepartureTime, "2026-03-05T06:25:00+04:00");
    assert.equal(result.runwayArrivalTime, null);
    assert.equal(result.revisedTime, "2026-03-05T06:15:00+04:00");
    assert.equal(result.predictedTime, "2026-03-05T06:20:00+04:00");
    assert.equal(result.runwayTime, "2026-03-05T06:25:00+04:00");
    assert.equal(result.terminal, "3");
    assert.equal(result.checkInDesk, "A18");
    assert.equal(result.gate, "B5");
    assert.equal(result.baggageBelt, "7");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("lookupAeroDataBox uses today's UTC date when date is null", async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl = "";
  try {
    globalThis.fetch = async (url) => {
      capturedUrl = url;
      return { ok: true, json: async () => ([{ number: "TK1", airline: {}, departure: { airport: {}, scheduledTime: {} }, arrival: { airport: {}, scheduledTime: {} } }]) };
    };
    await lookupAeroDataBox("TK1", null, "testkey");
    const today = new Date().toISOString().slice(0, 10);
    assert.ok(capturedUrl.includes(today), `Expected URL to contain ${today}, got: ${capturedUrl}`);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("lookupAeroDataBox throws 404 when array is empty", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ([]) });
    await assert.rejects(
      () => lookupAeroDataBox("ZZ0", "2026-03-05", "testkey"),
      (err) => { assert.equal(err.status, 404); return true; }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("lookupAeroDataBox maps upstream no-flight errors to 404", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ message: "No flight found for this date." })
    });
    await assert.rejects(
      () => lookupAeroDataBox("LH4589", "2026-06-14", "testkey"),
      (err) => { assert.equal(err.status, 404); return true; }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("an empty answer (204) means that there is no such flight", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(null, { status: 204 });
    await assert.rejects(() => lookupAeroDataBox("LH001", "2026-12-25", "testkey"), { status: 404, message: "No flight found for LH001 on 2026-12-25." });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
