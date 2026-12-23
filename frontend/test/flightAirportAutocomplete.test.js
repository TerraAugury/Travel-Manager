import test from "node:test";
import assert from "node:assert/strict";
import { bindFlightAirportAutocomplete } from "../src/flightAirportAutocomplete.js";

function input() {
  return {
    value: "",
    dataset: {},
    attrs: {},
    addEventListener(event, handler) { this[`_${event}`] = handler; },
    setAttribute(name, value) { this.attrs[name] = value; }
  };
}

test("airport autocomplete fills airport name from IATA selection", () => {
  const previousDocument = globalThis.document;
  const nodes = {
    "flight-dep-name": input(),
    "flight-dep-code": input(),
    "flight-arr-name": input(),
    "flight-arr-code": input()
  };
  globalThis.document = {
    body: { appendChild(node) { nodes[node.id] = node; } },
    createElement() { return { id: "", innerHTML: "" }; },
    getElementById(id) { return nodes[id] || null; }
  };
  try {
    bindFlightAirportAutocomplete();
    nodes["flight-dep-code"].value = "LHR";
    nodes["flight-dep-code"]._change();
    assert.equal(nodes["flight-dep-code"].value, "LHR");
    assert.match(nodes["flight-dep-name"].value, /Heathrow/i);
  } finally {
    globalThis.document = previousDocument;
  }
});
