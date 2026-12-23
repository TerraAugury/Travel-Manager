import test from "node:test";
import assert from "node:assert/strict";
import { countryCodes, countryName } from "../src/countries.js";
import { countryFlag } from "../src/insightsModules/countryFlags.js";
import { airportToCountry } from "../src/insightsModules/airportCountries.js";

test("a country has the name that Days by country uses for its airports", () => {
  assert.deepEqual(["DE", "FR", "GB", "CH"].map(countryName), ["Germany", "France", "United Kingdom", "Switzerland"]);
  assert.deepEqual([countryName(null), countryName("QQ")], ["Other", "Other"]);
});

test("every country the app knows can be chosen, sorted by name", () => {
  const names = countryCodes().map(countryName);
  const withoutAirport = ["Andorra", "Kosovo", "Liechtenstein", "Moldova", "Monaco", "San Marino", "Vatican City"];
  assert.deepEqual(names, [...new Set([...Object.values(airportToCountry), ...withoutAirport])].sort((a, b) => a.localeCompare(b)));
});

test("a country with trains but no airport has its flag", () => {
  assert.deepEqual(["MC", "LI", "XK"].map((code) => countryFlag(countryName(code))), ["🇲🇨", "🇱🇮", "🇽🇰"]);
});
