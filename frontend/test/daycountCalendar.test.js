import test from "node:test";
import assert from "node:assert/strict";
import { buildDailyCountryMap, renderDaycountView } from "../src/insightsModules/daycountScreen.js";
import { countryFlag } from "../src/insightsModules/countryFlags.js";
import { renderCalendarView } from "../src/insightsModules/daycountCalendar.js";

function flight({ date, from, to, pax = "Alice" }) {
  return {
    paxNames: [pax],
    route: {
      departure: { scheduled: `${date}T10:00:00Z`, iata: from },
      arrival: { iata: to }
    }
  };
}

function tripsFromRecords(records) {
  return [{ records, hotels: [] }];
}

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

test("buildDailyCountryMap assigns expected countries for two flights", () => {
  const trips = tripsFromRecords([
    flight({ date: "2025-01-05", from: "CDG", to: "JFK" }),
    flight({ date: "2025-01-10", from: "JFK", to: "CDG" })
  ]);
  const map = buildDailyCountryMap(trips, "Alice")[2025] || {};
  assert.equal(map["2025-01-01"], "France");
  assert.equal(map["2025-01-04"], "France");
  assert.equal(map["2025-01-05"], "United States");
  assert.equal(map["2025-01-09"], "United States");
  assert.equal(map["2025-01-10"], "France");
  assert.equal(map["2025-12-31"], "France");
});

test("countryFlag maps known country and falls back to white flag", () => {
  assert.equal(countryFlag("France"), "🇫🇷");
  assert.equal(countryFlag("Unknown"), "🏳");
});

test("renderCalendarView includes country flag for mapped day", () => {
  const html = renderCalendarView(2025, { "2025-01-05": "France" }, { France: 1 }, esc);
  assert.match(html, /🇫🇷/);
});

// Before the fix this never returned: the calendar searched for a free colour among 12 used ones.
test("the calendar shows a Passenger with more countries than there are colours", () => {
  const airports = ["JFK", "CDG", "FRA", "LHR", "MAD", "FCO", "ZRH", "VIE", "AMS", "BRU", "CPH", "ARN", "OSL"];
  const trips = tripsFromRecords(airports.slice(1).map((to, i) =>
    flight({ date: `2025-${String(i + 1).padStart(2, "0")}-10`, from: airports[i], to })));
  const element = () => ({ innerHTML: "", textContent: "", classList: { add() {}, remove() {}, toggle() {} }, insertAdjacentHTML() {}, closest: () => null, contains: () => false, querySelector: () => null });
  const els = { "daycount-passenger": element(), "daycount-year-list": element(), "daycount-results": element(), "daycount-empty": element() };
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: () => null };
  try {
    renderDaycountView({ trips, daycountState: { passenger: "Alice", year: 2025, viewMode: "calendar" }, els });
  } finally {
    globalThis.document = previousDocument;
  }
  const legend = [...els["daycount-results"].innerHTML.matchAll(/palette-(\d+)\)"><\/span><span class="daycount-cal-legend-name">([^<]+)</g)];
  assert.equal(legend.length, 13);
  assert.equal(legend[0][1], "1");
  assert.equal(legend[12][1], "1"); // the 13th country starts again with the first colour
});
