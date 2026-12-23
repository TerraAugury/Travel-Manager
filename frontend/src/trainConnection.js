// THE RULE for a Connection of trains, as in GLOSSARY.md, for one Passenger under one booking reference, or
// none: the next train leaves within 4 hours, from the same station or another one in that city, and not
// back to where they were. Flights have their own rule in connection.js.
import { elapsed } from "./flight.js";

const LONGEST_WAIT_MINUTES = 4 * 60;
const ONE_CITY_KM = 10;
const ONE_STATION_KM = 1;

const placeOf = (train, side) => ({ latitude: train[`${side}Latitude`], longitude: train[`${side}Longitude`], name: train[`${side}Name`].toLowerCase() });

export function distanceKm(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function isWithin(km, a, b) {
  const located = [a, b].every(({ latitude, longitude }) => latitude !== null && longitude !== null);
  return located ? distanceKm(a, b) <= km : a.name === b.name;
}

export function trainFollows(chain, next) {
  const last = chain[chain.length - 1];
  const wait = elapsed(last, last.arrivalLocal ? "arrival" : "departure", next, "departure");
  return wait !== null && wait >= 0 && wait <= LONGEST_WAIT_MINUTES
    && isWithin(ONE_CITY_KM, placeOf(last, "arrival"), placeOf(next, "departure"))
    && !chain.some((train) => isWithin(ONE_STATION_KM, placeOf(train, "departure"), placeOf(next, "arrival")));
}
