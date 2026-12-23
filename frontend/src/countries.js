// Country codes of stations, and the names the app has always used for the countries of airports.
import { airportToCountry } from "./insightsModules/airportCountries.js";

const NAMES = new Intl.DisplayNames("en", { type: "region", fallback: "none" });
const WITHOUT_AIRPORT = ["AD", "LI", "MC", "MD", "SM", "VA", "XK"]; // the app knows the others from their airports
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

function nameOf(code) {
  try { return NAMES.of(code); } catch { return undefined; }
}

export const countryName = (code) => nameOf(code) || "Other";

// Every country a station can be in, by name. Worked out once: it takes a few hundred lookups.
let codes = null;
export function countryCodes() {
  const known = new Set([...Object.values(airportToCountry), ...WITHOUT_AIRPORT.map(nameOf)]);
  codes ||= LETTERS.flatMap((first) => LETTERS.map((second) => first + second))
    .map((code) => [code, nameOf(code)])
    .filter(([code, name]) => known.has(name) && new Intl.Locale(`und-${code}`).region === code) // not the retired codes, such as DD
    .sort(([, a], [, b]) => a.localeCompare(b))
    .map(([code]) => code);
  return codes;
}
