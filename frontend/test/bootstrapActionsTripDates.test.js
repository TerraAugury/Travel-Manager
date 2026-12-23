import test from "node:test";
import assert from "node:assert/strict";
import { createActions } from "../src/bootstrapActions.js";

function makeDeps(overrides = {}) {
  const state = { token: "t1", selectedTripId: "trip-1", trips: [] };
  return {
    api: {
      async deleteFlight() {},
      async createFlight() {}
    },
    getState: () => state,
    runtime: { isOffline: false, editingFlightId: null, editingHotelId: null },
    readCreateTripBody() {},
    readUpdateTripBody() {},
    readCreateFlightBody() { return { flightNumber: "LX1", passengerNames: [] }; },
    readCreateHotelBody() {},
    fillFlightForm() {},
    fillHotelForm() {},
    setOverlayEditMode() {},
    requireOnline() { return true; },
    formatLegacyImportError() {},
    formatLegacyImportSuccess() {},
    importLegacyFromFile() {},
    clearEventEditors() {},
    syncTripEditor() {},
    async fullRefresh() {},
    async refreshTripDetails() {},
    renderApp() {},
    insights: { async refresh() {} },
    setOffline() {},
    setSelectedTripId() {},
    setToken() {},
    setUser() {},
    setTrips() {},
    setFlights() {},
    setHotels() {},
    setPassengers() {},
    ...overrides
  };
}

test("onUpsertFlight performs full refresh so trip selector dates update", async () => {
  let fullRefreshCalls = 0;
  const actions = createActions(makeDeps({
    async fullRefresh() { fullRefreshCalls += 1; }
  }));
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: (id) => (id === "flight-overlay-title" ? { textContent: "Add Flight" } : null) };
  try {
    await actions.onUpsertFlight({ preventDefault() {}, target: { reset() {} } });
  } finally {
    globalThis.document = previousDocument;
  }
  assert.equal(fullRefreshCalls, 1);
});

test("onDeleteFlight performs full refresh so trip selector dates update", async () => {
  let fullRefreshCalls = 0;
  const actions = createActions(makeDeps({
    async fullRefresh() { fullRefreshCalls += 1; }
  }));
  await actions.onDeleteFlight("flight-1");
  assert.equal(fullRefreshCalls, 1);
});

test("onDeleteFlight uses the selected Trip unless it is given one", async () => {
  const deleted = [];
  const deps = makeDeps();
  deps.api.deleteFlight = async (token, tripId, flightId) => { deleted.push([tripId, flightId]); };
  const actions = createActions(deps);
  await actions.onDeleteFlight("flight-1");
  await actions.onDeleteFlight("flight-2", "trip-2");
  assert.deepEqual(deleted, [["trip-1", "flight-1"], ["trip-2", "flight-2"]]);
});
