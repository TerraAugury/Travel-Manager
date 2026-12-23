import test from "node:test";
import assert from "node:assert/strict";
import { renderUpcomingScreen } from "../src/insightsModules/upcomingScreen.js";
import { setShowPastTrips } from "../src/state.js";

test("renderUpcomingScreen handles edit clicks from text nodes inside the button", () => {
  const previousElement = globalThis.Element;
  class MockElement {}
  globalThis.Element = MockElement;
  try {
    setShowPastTrips(true);
    const listEl = {
      innerHTML: "",
      onclick: null,
      querySelectorAll() { return []; }
    };
    const emptyEl = {
      classList: { add() {}, remove() {} }
    };
    const button = Object.assign(new MockElement(), {
      closest(selector) {
        if (selector === "[data-edit-flight]") return { getAttribute: (name) => (name === "data-trip-id" ? "trip-1" : "flight-1") };
        if (selector === "[data-del-flight]" || selector === "[data-toggle-connecting]") return null;
        return null;
      }
    });
    let editedTripId = "";
    let editedFlightId = "";
    renderUpcomingScreen({
      trips: [{ id: "trip-1", records: [{ id: "flight-1", flightDate: "2026-02-12T08:00:00Z", route: { departure: { iata: "LHR" }, arrival: { iata: "JFK" }, flightNumber: "BA123" }, paxNames: ["Ben"] }] }],
      upcomingState: { passenger: "" },
      els: { "upcoming-list": listEl, "upcoming-empty": emptyEl, "upcoming-passenger": null },
      actions: { onEditFlight: (tripId, flightId) => { editedTripId = tripId; editedFlightId = flightId; } }
    });
    listEl.onclick({ target: { parentElement: button } });
    assert.equal(editedTripId, "trip-1");
    assert.equal(editedFlightId, "flight-1");
  } finally {
    globalThis.Element = previousElement;
  }
});
