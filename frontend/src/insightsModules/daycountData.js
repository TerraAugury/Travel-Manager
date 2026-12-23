import { countryName } from "../countries.js";
import { legsFromTrips } from "../legs.js";
import { airportToCountry } from "./airportCountries.js";

const PALETTE_SIZE = 12;

export function mapIataToCountry(code) {
  const iata = String(code || "").trim().toUpperCase();
  return airportToCountry[iata] || "Other";
}

export function startOfUtcDay(date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

const midnight = (day) => new Date(`${day}T00:00:00Z`);
const countryOf = (leg, side) => (leg.kind === "train" ? countryName(leg[`${side}Country`]) : mapIataToCountry(leg[`${side}Code`]));

// The flights and trains of a Passenger. `date` and `arrivalDate` are midnight UTC of the local day of
// departure and arrival, so UTC getters read that day.
export function getPassengerFlights(trips, passenger) {
  if (!passenger) return [];
  let day = "";
  return legsFromTrips(trips, passenger).map((leg) => {
    // Eastbound over the date line, the next flight can leave on an earlier local day.
    // Hold the day so that no day is counted twice.
    if (leg.listDay > day) day = leg.listDay;
    return {
      date: midnight(day),
      // The same day when the arrival is not known, or on an earlier date over the date line.
      arrivalDate: midnight(leg.arrivalDay > day ? leg.arrivalDay : day),
      departureCountry: countryOf(leg, "departure"),
      arrivalCountry: countryOf(leg, "arrival")
    };
  });
}

export function buildCountryColorMap(trips, passenger) {
  const flights = getPassengerFlights(trips, passenger);
  const nextMap = new Map();
  let nextIndex = 1;
  const touch = (country) => {
    const key = String(country || "Other").trim() || "Other";
    if (nextMap.has(key)) return;
    nextMap.set(key, nextIndex);
    nextIndex = nextIndex >= PALETTE_SIZE ? 1 : nextIndex + 1;
  };
  for (const flight of flights) {
    touch(flight.departureCountry);
    touch(flight.arrivalCountry);
  }
  return Object.fromEntries(nextMap);
}
