import test from "node:test";
import assert from "node:assert/strict";
import { applySavedRouteFallback, resetFlightLookupFallback, validateFlightSave } from "../src/flightFallbackState.js";

function withDocument(nodes, fn) {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById(id) { return nodes[id] || null; } };
  try {
    fn();
  } finally {
    globalThis.document = previousDocument;
  }
}

function makeNodes() {
  return {
    "flight-form": { dataset: {} },
    "flight-lookup-status": { textContent: "" },
    "flight-lookup-date": { value: "" },
    "flight-airline": { value: "" },
    "flight-dep-name": { value: "" },
    "flight-dep-code": { value: "" },
    "flight-arr-name": { value: "" },
    "flight-arr-code": { value: "" },
    "flight-dep-time": { value: "" },
    "flight-arr-time": { value: "" }
  };
}

test("applySavedRouteFallback fills the route", () => {
  const nodes = makeNodes();
  withDocument(nodes, () => {
    applySavedRouteFallback({
      airline: "Lufthansa",
      departure_airport_name: "Frankfurt",
      departure_airport_code: "FRA",
      arrival_airport_name: "Hamburg",
      arrival_airport_code: "HAM"
    }, "2026-03-08", "Lookup failed.");
  });
  assert.equal(nodes["flight-form"].dataset.lookupFallback, "database");
  assert.equal(nodes["flight-airline"].value, "Lufthansa");
  assert.equal(nodes["flight-dep-code"].value, "FRA");
});

test("validateFlightSave blocks fallback save when required fields are missing", () => {
  const nodes = makeNodes();
  nodes["flight-form"].dataset.lookupFallback = "manual";
  withDocument(nodes, () => {
    assert.equal(validateFlightSave(), false);
    assert.match(nodes["flight-lookup-status"].textContent, /complete route, travel date/i);
    resetFlightLookupFallback();
  });
  assert.equal(nodes["flight-form"].dataset.lookupFallback, undefined);
});
