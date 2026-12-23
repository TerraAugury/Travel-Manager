import test from "node:test";
import assert from "node:assert/strict";
import { renderTripEvents } from "../src/tripEventTiles.js";

function makeTarget(dataset) {
  return {
    closest(selector) {
      if (selector === "[data-edit-flight]" && dataset.editFlight) return { dataset: { editFlight: dataset.editFlight } };
      if (selector === "[data-del-flight]" && dataset.delFlight) return { dataset: { delFlight: dataset.delFlight } };
      if (selector === "[data-del-hotel]" && dataset.delHotel) return { dataset: { delHotel: dataset.delHotel } };
      if (selector === "[data-copy-hotel-id]" && dataset.copyHotelId) return { dataset: { copyHotelId: dataset.copyHotelId } };
      if (selector === "[data-toggle-connecting]") return null;
      return null;
    }
  };
}

function createListEl() {
  return { innerHTML: "", onclick: null, querySelectorAll() { return []; } };
}

test("renderTripEvents wires edit and delete flight callbacks", async () => {
  const previousDocument = globalThis.document;
  const previousElement = globalThis.Element;
  const list = createListEl();
  let editedId = "";
  let deletedId = "";
  class MockElement {}
  globalThis.document = { getElementById(id) { return id === "trip-events-list" ? list : null; } };
  globalThis.Element = MockElement;
  try {
    const editTarget = Object.assign(new MockElement(), makeTarget({ editFlight: "f1" }));
    const deleteTarget = Object.assign(new MockElement(), makeTarget({ delFlight: "f1" }));
    renderTripEvents(
      { flights: [{ id: "f1", flight_number: "BA123", departure_airport_code: "LHR", arrival_airport_code: "JFK", departure_scheduled_local: "2026-03-10T10:00", arrival_scheduled_local: "2026-03-10T14:00" }], hotels: [] },
      { onEditFlight: (id) => { editedId = id; }, onDeleteFlight: async (id) => { deletedId = id; } },
      { confirmAction: async () => true }
    );
    await list.onclick({ target: editTarget });
    await list.onclick({ target: deleteTarget });
    assert.equal(editedId, "f1");
    assert.equal(deletedId, "f1");
  } finally {
    globalThis.document = previousDocument;
    globalThis.Element = previousElement;
  }
});

test("renderTripEvents handles edit clicks from text nodes inside the button", async () => {
  const previousDocument = globalThis.document;
  const previousElement = globalThis.Element;
  const list = createListEl();
  let editedId = "";
  class MockElement {}
  globalThis.document = { getElementById(id) { return id === "trip-events-list" ? list : null; } };
  globalThis.Element = MockElement;
  try {
    const button = Object.assign(new MockElement(), makeTarget({ editFlight: "f2" }));
    renderTripEvents(
      { flights: [{ id: "f2", flight_number: "BA456", departure_airport_code: "LHR", arrival_airport_code: "MAD", departure_scheduled_local: "2026-03-11T10:00", arrival_scheduled_local: "2026-03-11T13:00" }], hotels: [] },
      { onEditFlight: (id) => { editedId = id; } },
      { confirmAction: async () => true }
    );
    await list.onclick({ target: { parentElement: button } });
    assert.equal(editedId, "f2");
  } finally {
    globalThis.document = previousDocument;
    globalThis.Element = previousElement;
  }
});
