import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { setFlightProvider } from "../src/state.js";
import { renderTodayScreen } from "../src/insightsModules/todayScreen.js";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-03-06T12:00:00Z") });

function classListMock() { return { add() {}, remove() {} }; }

function createCard() {
  const statusEl = { textContent: "", classList: { add() {}, remove() {} } };
  const metaEl = { innerHTML: "" };
  return {
    querySelector(selector) {
      if (selector === ".today-flight-status") return statusEl;
      if (selector === ".today-flight-live-meta") return metaEl;
      return null;
    }
  };
}

function createFlightsEl() {
  const flightsEl = {
    classList: classListMock(),
    _buttons: [],
    _innerHTML: "",
    set innerHTML(value) {
      this._innerHTML = value;
      const matches = [...String(value).matchAll(/data-flight-number=\"([^\"]+)\"[^>]*data-flight-date=\"([^\"]*)\"/g)];
      this._buttons = matches.map((match) => {
        const attrs = { "data-flight-number": match?.[1] || "", "data-flight-date": match?.[2] || "" };
        const card = createCard();
        const listeners = {};
        return {
          disabled: false,
          textContent: "Refresh status",
          getAttribute(name) { return attrs[name] || ""; },
          addEventListener(type, fn) { listeners[type] = fn; },
          closest(selector) { return selector === ".today-flight-card" ? card : null; },
          click() { listeners.click?.(); }
        };
      });
    },
    get innerHTML() { return this._innerHTML; },
    querySelectorAll(selector) {
      return selector === ".today-refresh-btn" ? this._buttons : [];
    }
  };
  return flightsEl;
}

test("Today refresh uses provider from state", async () => {
  const previousDocument = globalThis.document;
  const balanceEl = { textContent: "" };
  globalThis.document = {
    getElementById(id) { return id === "today-balance" ? balanceEl : null; }
  };
  setFlightProvider("flightera");
  const emptyEl = { textContent: "", classList: classListMock() };
  const flightsEl = createFlightsEl();
  let calledWith = null;
  const api = {
    async listFlightsToday() {
      return {
        date: "2026-03-06",
        flights: [{
          id: "f1",
          flightNumber: "BA123",
          airline: "BA",
          departureCode: "LHR",
          arrivalCode: "JFK",
          departureScheduled: "2026-03-06T10:00:00+00:00",
          arrivalScheduled: "2026-03-06T14:00:00+00:00",
          passengerNames: ["Alice"]
        }]
      };
    },
    async lookupFlight(...args) {
      calledWith = args;
      return { status: "Scheduled" };
    }
  };
  try {
    await renderTodayScreen({
      els: { "today-empty": emptyEl, "today-flights": flightsEl },
      token: "token-1",
      api,
      esc: (v) => String(v)
    });
    flightsEl.querySelectorAll(".today-refresh-btn")[0].click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(calledWith[2], "flightera");
  } finally {
    globalThis.document = previousDocument;
  }
});

test("Today screen merges same operational flight and combines passengers", async () => {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById() { return null; } };
  const emptyEl = { textContent: "", classList: classListMock() };
  const flightsEl = createFlightsEl();
  const api = {
    async listFlightsToday() {
      return {
        date: "2026-03-06",
        flights: [
          { id: "f1", flightNumber: "BA123", airline: "BA", departureCode: "LHR", arrivalCode: "JFK", departureScheduled: "2026-03-06T10:00:00+00:00", arrivalScheduled: "2026-03-06T14:00:00+00:00", passengerNames: ["Alice"] },
          { id: "f2", flightNumber: "BA123", airline: "BA", departureCode: "LHR", arrivalCode: "JFK", departureScheduled: "2026-03-06T10:00:00+00:00", arrivalScheduled: "2026-03-06T14:00:00+00:00", passengerNames: ["Bob"] }
        ]
      };
    },
    async lookupFlight() { return { status: "Scheduled" }; }
  };
  try {
    await renderTodayScreen({
      els: { "today-empty": emptyEl, "today-flights": flightsEl },
      token: "token-1",
      api,
      esc: (v) => String(v)
    });
    assert.equal(flightsEl.querySelectorAll(".today-refresh-btn").length, 1);
    assert.match(flightsEl.innerHTML, /Alice/);
    assert.match(flightsEl.innerHTML, /Bob/);
  } finally {
    globalThis.document = previousDocument;
  }
});

test("Today screen hydrates cached live status from API payload", async () => {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById() { return null; } };
  const emptyEl = { textContent: "", classList: classListMock() };
  const flightsEl = createFlightsEl();
  let lookupCalls = 0;
  const api = {
    async listFlightsToday() {
      return {
        date: "2026-03-06",
        flights: [{ id: "f1", flightNumber: "BA123", airline: "BA", departureCode: "LHR", arrivalCode: "JFK", departureScheduled: "2026-03-06T10:00:00+00:00", arrivalScheduled: "2026-03-06T14:00:00+00:00", passengerNames: ["Alice"], liveStatus: "On time", liveLookup: { status: "Scheduled" }, liveRefreshedAt: Date.now() - 60000 }]
      };
    },
    async lookupFlight() { lookupCalls += 1; return { status: "Scheduled" }; }
  };
  try {
    await renderTodayScreen({ els: { "today-empty": emptyEl, "today-flights": flightsEl }, token: "token-1", api, esc: (v) => String(v), userId: "u1" });
    flightsEl.querySelectorAll(".today-refresh-btn")[0].click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(lookupCalls, 0);
  } finally {
    globalThis.document = previousDocument;
  }
});

async function todayCards(apiFlights, records, date) {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById() { return null; } };
  const flightsEl = createFlightsEl();
  try {
    await renderTodayScreen({
      els: { "today-empty": { classList: classListMock() }, "today-flights": flightsEl },
      token: "token-1", trips: [{ id: "t1", records }],
      api: { async listFlightsToday() { return { date, flights: apiFlights }; } }
    });
    return flightsEl.innerHTML.split("<details").slice(1);
  } finally {
    globalThis.document = previousDocument;
  }
}
const TONIGHT = { iata: "LAX", scheduled: "2026-03-07T04:00:00.000Z", scheduledLocal: "2026-03-06T20:00", timezone: "America/Los_Angeles" };
const LANDING = { iata: "SFO", scheduled: "2026-03-07T05:30:00.000Z", scheduledLocal: "2026-03-06T21:30", timezone: "America/Los_Angeles" };
const API_ROW = {
  id: "f1", flightNumber: "UA1", departureCode: "LAX", arrivalCode: "SFO", passengerNames: ["Alice"],
  departureScheduled: TONIGHT.scheduled, departureScheduledLocal: TONIGHT.scheduledLocal,
  arrivalScheduled: LANDING.scheduled, arrivalScheduledLocal: LANDING.scheduledLocal
};

test("Today shows one card for a flight in both the API payload and the export, old or new", async () => {
  const record = (departure, arrival) => ({ id: "f1", paxNames: ["Alice"], route: { flightNumber: "UA1", departure, arrival } });
  const cached = record({ iata: "LAX", scheduled: TONIGHT.scheduled }, { iata: "SFO", scheduled: LANDING.scheduled });
  for (const exported of [record(TONIGHT, LANDING), cached]) {
    const cards = await todayCards([API_ROW], [exported], "2026-03-06");
    assert.equal(cards.length, 1);
    assert.match(cards[0], /flight-time">20:00/);
    assert.match(cards[0], /data-flight-date="2026-03-06"/);
  }
});

test("Today keeps tonight's flight when the UTC date is already tomorrow", async () => {
  const previousZone = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  mock.timers.setTime(Date.parse("2026-03-07T02:00:00Z"));
  try {
    assert.equal((await todayCards([API_ROW], [], "2026-03-07")).length, 1);
  } finally {
    if (previousZone === undefined) delete process.env.TZ; else process.env.TZ = previousZone;
  }
});
