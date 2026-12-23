// The map draws one point per city, in the middle of its airports. Cities that only share a name must not share it.
import test from "node:test";
import assert from "node:assert/strict";
import { buildCityIndexFromAirportCoords, getMapNodeFromAirportCode } from "../src/insightsModules/mapGeo.js";
import { distanceKm } from "../src/trainConnection.js";

const cities = buildCityIndexFromAirportCoords();
const place = ({ lat, lon }) => ({ latitude: lat, longitude: lon });

test("every airport is near the point of its city", () => {
  const far = [...cities.values()].flatMap(({ city, airports, ...middle }) => airports
    .filter((airport) => distanceKm(place(airport), place(middle)) > 100).map(({ code }) => `${city} ${code}`));
  assert.deepEqual(far, []);
});

test("a flight to Barcelona ends in Spain", () => {
  const { lat, lon, airports } = getMapNodeFromAirportCode("BCN", cities);
  assert.deepEqual([Math.round(lat), Math.round(lon), airports.map(({ code }) => code)], [41, 2, ["BCN"]]);
});

test("no airport or city name has garbled accents", () => {
  assert.deepEqual([...cities.values()].flatMap(({ city, airports }) => [city, ...airports.map(({ name }) => name)]).filter((name) => /[ÃÂÄÅ][\u0080-\u00bf\u2018-\u2122\u0152-\u017e]/.test(name)), []);
});
