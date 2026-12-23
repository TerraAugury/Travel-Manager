// What the boarding passes show: from the saved flights to one pass per route that people fly together.
import { connections } from "./connection.js";
import { compareFlights } from "./flight.js";
import { distanceKm } from "./trainConnection.js";

// THE RULE for one flight that was saved more than once, e.g. under two PNRs: same number, same
// local departure day, same airports. Where an airport is not known, also the same departure time.
// A station has no code, so trains take the departure time. That does not say where people get off: see keyed().
export function flightKey({ key, kind, flightNumber, day, departureCode, arrivalCode, departureLocal, id }) {
  if (key) return key;
  const number = flightNumber.replace(/\s+/g, "").toUpperCase();
  const place = departureCode && arrivalCode ? "airports" : departureLocal;
  return number && day && place ? [...(kind === "train" ? [kind] : []), number, day, departureCode, arrivalCode, place].join("__") : `id ${id}`;
}

const ONE_STATION_KM = 2; // feeds place a large station differently
const arrivalOf = (train) => ({ latitude: train.arrivalLatitude, longitude: train.arrivalLongitude });
const isLocated = (train) => train.arrivalLatitude !== null && train.arrivalLongitude !== null;

// Copies of one train differ: in the name of a station, by a few minutes, or without an arrival time.
function endTogether(a, b) {
  if (a.arrivalName.toLowerCase() === b.arrivalName.toLowerCase()) return true;
  if (isLocated(a) && isLocated(b)) return distanceKm(arrivalOf(a), arrivalOf(b)) <= ONE_STATION_KM;
  return Boolean(a.arrivalLocal) && a.arrivalLocal === b.arrivalLocal;
}

// Gives each train the key of the ride it is a copy of, among all of `legs`: people who get off at different
// stations have different rides. Call it before flightKey() wherever trains are counted or put together.
export function keyed(legs) {
  const rides = new Map();
  return legs.map((leg) => {
    if (leg.kind !== "train") return leg;
    const departure = flightKey({ ...leg, key: "" });
    const same = rides.get(departure) || [];
    rides.set(departure, same);
    let ride = same.find(({ copies }) => copies.some((copy) => endTogether(copy, leg)));
    if (!ride) same.push(ride = { key: `${departure}__${leg.arrivalName}__${leg.arrivalLocal}`, copies: [] });
    ride.copies.push(leg);
    return { ...leg, key: ride.key };
  });
}

// The best known copy of one flight; what it lacks comes from the others.
function combine(same) {
  const best = { ...(same.find((flight) => flight.departureExact && flight.arrivalExact) || same.find((flight) => flight.departureLocal && flight.arrivalLocal) || same[0]) };
  for (const field of ["airline", "departureName", "arrivalName"]) best[field] ||= same.find((flight) => flight[field])?.[field] || "";
  for (const side of ["departure", "arrival"]) {
    const known = !best[`${side}Local`] && same.find((flight) => flight[`${side}Local`]);
    // Together, or the time and its instant would disagree.
    for (const field of known ? ["Local", "Time", "Day", "Instant", "Exact"].map((name) => side + name) : []) if (field in known) best[field] = known[field];
  }
  return { ...best, passengers: [...new Set(same.flatMap((flight) => flight.passengers))], bookings: same.flatMap((flight) => flight.bookings || [flight]) };
}

function groupBy(keyOf, flights) {
  const byKey = new Map();
  for (const flight of flights) byKey.set(keyOf(flight), [...(byKey.get(keyOf(flight)) || []), flight]);
  return byKey;
}

// One pass per Connection, or per flight outside one, for all Passengers on exactly those flights:
// { id, passengers, legs }. A leg is a flight with its `bookings` (the saved flights of these
// Passengers), and with the `others` who are on it but not on this pass, and their `otherBookings`.
export function boardingPasses(legs) {
  const flights = keyed(legs);
  const saved = groupBy(flightKey, [...flights].sort(compareFlights));
  const passes = new Map(); // the flights' keys -> their Passengers
  const add = (keys, names) => passes.set(keys.join(" "), { keys, passengers: [...(passes.get(keys.join(" "))?.passengers || []), ...names] });
  const travelling = new Set(); // "name key": on a flight as part of a Connection
  // One Passenger's Connection can lie in several records of one PNR, so those are one flight first.
  const booked = [...groupBy((flight) => `${flightKey(flight)} ${flight.pnr}`, flights).values()].map(combine);
  for (const { flights: chain, passengers } of connections(booked)) {
    const keys = chain.map(flightKey);
    add(keys, passengers.filter((name) => !passes.get(keys.join(" "))?.passengers.includes(name)));
    for (const name of passengers) for (const key of keys) travelling.add(`${name} ${key}`);
  }
  for (const [key, same] of saved) {
    const alone = [...new Set(same.flatMap((flight) => flight.passengers))].filter((name) => !travelling.has(`${name} ${key}`));
    if (alone.length || same.some((flight) => !flight.passengers.length)) add([key], alone);
  }
  const leg = (key, passengers, only) => {
    const isOurs = (flight) => flight.passengers.some((name) => passengers.includes(name)) || (only && !flight.passengers.length);
    const [ours, theirs] = [saved.get(key).filter(isOurs), saved.get(key).filter((flight) => !isOurs(flight))];
    const others = [...new Set(saved.get(key).flatMap((flight) => flight.passengers))].filter((name) => !passengers.includes(name));
    return { ...combine(ours), others, otherBookings: theirs };
  };
  return [...passes].map(([id, { keys, passengers }]) => ({ id, passengers, legs: keys.map((key) => leg(key, passengers, keys.length === 1)) }))
    .sort((a, b) => compareFlights(a.legs[0], b.legs[0]));
}
