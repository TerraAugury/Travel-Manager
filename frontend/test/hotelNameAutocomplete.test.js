import test from "node:test";
import assert from "node:assert/strict";
import { bindHotelNameAutocomplete } from "../src/hotelNameAutocomplete.js";

function input() {
  return {
    value: "",
    dataset: {},
    attrs: {},
    addEventListener(event, handler) { this[`_${event}`] = handler; },
    setAttribute(name, value) { this.attrs[name] = value; }
  };
}

test("hotel autocomplete loads accessible hotel names into a datalist", async () => {
  const previousDocument = globalThis.document;
  const previousFetch = globalThis.fetch;
  const nodes = { "hotel-name": input() };
  globalThis.fetch = async () => ({ ok: true, async text() { return JSON.stringify({ items: ["Hilton", "Marriott"] }); } });
  globalThis.document = {
    body: { appendChild(node) { nodes[node.id] = node; } },
    createElement() { return { id: "", innerHTML: "" }; },
    getElementById(id) { return nodes[id] || null; }
  };
  try {
    bindHotelNameAutocomplete({ getToken: () => "token-1" });
    await nodes["hotel-name"]._focus();
    assert.equal(nodes["hotel-name"].attrs.list, "hotel-name-list");
    assert.match(nodes["hotel-name-list"].innerHTML, /Hilton/);
    assert.match(nodes["hotel-name-list"].innerHTML, /Marriott/);
  } finally {
    globalThis.document = previousDocument;
    globalThis.fetch = previousFetch;
  }
});
