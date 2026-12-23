import test from "node:test";
import assert from "node:assert/strict";
import { fillFlightForm, readCreateFlightBody } from "../src/forms.js";
import { bindFlightLookup } from "../src/flightLookup.js";

function makeButton() {
  return {
    disabled: false,
    textContent: "Lookup",
    addEventListener(event, handler) {
      if (event === "click") this._click = handler;
    }
  };
}

function makeDom() {
  const nodes = {
    "flight-form": { dataset: {} },
    "flight-lookup-btn": makeButton(),
    "flight-number": { value: "" },
    "flight-airline": { value: "" },
    "flight-pnr": { value: "" },
    "flight-lookup-date": { value: "" },
    "flight-dep-name": { value: "" },
    "flight-dep-code": { value: "" },
    "flight-arr-name": { value: "" },
    "flight-arr-code": { value: "" },
    "flight-dep-time": { value: "" },
    "flight-arr-time": { value: "" },
    "flight-lookup-status": { textContent: "" }
  };
  return {
    nodes,
    document: { getElementById(id) { return nodes[id] || null; } }
  };
}

test("flight lookup keeps the typed PNR when the provider omits it", async () => {
  const previousDocument = globalThis.document;
  const { nodes, document } = makeDom();
  globalThis.document = document;
  try {
    fillFlightForm({
      flight_number: "LX100",
      pnr: "ABC123",
      departure_scheduled: "2026-03-08T08:00:00Z",
      arrival_scheduled: "2026-03-08T10:00:00Z"
    });
    nodes["flight-lookup-date"].value = "2026-03-08";
    bindFlightLookup({
      lookupFn: async () => ({
        flight_number: "LX100",
        airline: "Luxair",
        departure_airport_name: "Luxembourg",
        departure_airport_code: "LUX",
        arrival_airport_name: "London City",
        arrival_airport_code: "LCY",
        departure_scheduled: "2026-03-08T08:15:00Z",
        arrival_scheduled: "2026-03-08T10:05:00Z",
        pnr: null
      }),
      lookupSavedRouteFn: async () => null
    });
    await nodes["flight-lookup-btn"]._click();
    assert.equal(nodes["flight-pnr"].value, "ABC123");
    assert.equal(nodes["flight-airline"].value, "Luxair");
    assert.equal(nodes["flight-lookup-status"].textContent, "✓ Details auto-filled");
  } finally {
    globalThis.document = previousDocument;
  }
});

test("flight lookup falls back to saved route when provider call fails", async () => {
  const previousDocument = globalThis.document;
  const { nodes, document } = makeDom();
  globalThis.document = document;
  try {
    nodes["flight-number"].value = "LH123";
    nodes["flight-lookup-date"].value = "2026-03-08";
    bindFlightLookup({
      lookupFn: async () => { throw new Error("Provider unavailable."); },
      lookupSavedRouteFn: async () => ({
        airline: "Lufthansa",
        departure_airport_name: "Frankfurt",
        departure_airport_code: "FRA",
        departure_timezone: "Europe/Berlin",
        arrival_airport_name: "Hamburg",
        arrival_airport_code: "HAM",
        arrival_timezone: "Europe/Berlin"
      })
    });
    await nodes["flight-lookup-btn"]._click();
    assert.equal(nodes["flight-airline"].value, "Lufthansa");
    assert.equal(nodes["flight-dep-code"].value, "FRA");
    assert.equal(nodes["flight-arr-code"].value, "HAM");
    assert.equal(nodes["flight-lookup-date"].value, "2026-03-08");
    assert.equal(nodes["flight-dep-time"].value, "");
    assert.match(nodes["flight-lookup-status"].textContent, /most recent saved route/i);
  } finally {
    globalThis.document = previousDocument;
  }
});

async function lookUpTwice(second, typeBetween = () => {}) {
  const previousDocument = globalThis.document;
  const { nodes, document } = makeDom();
  globalThis.document = document;
  const answers = [{ flight_number: "LH1", departure_airport_name: "Frankfurt", departure_airport_code: "FRA", departure_scheduled_local: "2026-03-08T08:00" }];
  try {
    Object.assign(nodes["flight-number"], { value: "LH1" });
    nodes["flight-lookup-date"].value = "2026-03-08";
    bindFlightLookup({
      lookupFn: async () => { if (answers.length) return answers.pop(); throw new Error("Provider unavailable."); },
      lookupSavedRouteFn: second
    });
    await nodes["flight-lookup-btn"]._click();
    assert.equal(nodes["flight-dep-code"].value, "FRA");
    typeBetween(nodes);
    await nodes["flight-lookup-btn"]._click();
  } finally {
    globalThis.document = previousDocument;
  }
  return nodes;
}
const noSavedRoute = async () => null;
const typeTimes = (nodes) => { nodes["flight-dep-time"].value = "2026-03-08T09:30"; nodes["flight-arr-name"].value = "Typed"; };

test("a failed lookup clears what the previous lookup filled in", async () => {
  const nodes = await lookUpTwice(noSavedRoute);
  assert.equal(nodes["flight-dep-name"].value, "");
  assert.equal(nodes["flight-dep-time"].value, "");
  assert.match(nodes["flight-lookup-status"].textContent, /enter route manually/i);
});

test("a failed lookup keeps what the User typed", async () => {
  const nodes = await lookUpTwice(noSavedRoute, typeTimes);
  assert.equal(nodes["flight-dep-time"].value, "2026-03-08T09:30");
  assert.equal(nodes["flight-arr-name"].value, "Typed");
});

test("a saved route replaces the route but keeps the times the User typed", async () => {
  const nodes = await lookUpTwice(async () => ({ departure_airport_code: "HAM", arrival_airport_code: "PMI" }), typeTimes);
  assert.equal(nodes["flight-dep-code"].value, "HAM");
  assert.equal(nodes["flight-dep-time"].value, "2026-03-08T09:30");
});

test("a corrected airport does not keep the old airport's timezone", () => {
  const previousDocument = globalThis.document;
  const { nodes, document } = makeDom();
  globalThis.document = document;
  try {
    fillFlightForm({ departure_scheduled_local: "2026-03-08T08:00", departure_airport_code: "SIN", departure_timezone: "Asia/Singapore", arrival_airport_code: "FRA", arrival_timezone: "Europe/Berlin" });
    assert.equal(readCreateFlightBody().departureTimezone, "Asia/Singapore");
    nodes["flight-dep-code"].value = "LHR";
    const body = readCreateFlightBody();
    assert.equal(body.departureTimezone, null);
    assert.equal(body.arrivalTimezone, "Europe/Berlin");
  } finally {
    globalThis.document = previousDocument;
  }
});
