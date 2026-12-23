import { flightKey, keyed } from "../passes.js";
import { legsFromTrips } from "../legs.js";

export function normalizePassengerNames(names) {
  const seen = new Map();
  for (const raw of Array.isArray(names) ? names : []) {
    const cleaned = String(raw || "").trim().replace(/\s+/g, " ");
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) seen.set(key, cleaned);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

// `date` is the instant, for "past or next"; `year` and `listDay` are local.
export function getPassengerFlights(trips, passengerName) {
  if (passengerName !== null && !passengerName) return [];
  return legsFromTrips(trips, passengerName || "").map((flight) => ({
    ...flight,
    date: new Date(flight.departureInstant ?? flight.listDay),
    year: Number(flight.listDay.slice(0, 4)),
    paxNames: normalizePassengerNames(flight.passengers)
  }));
}

export function dedupeFlightsForMap(flights) {
  const seen = new Map();
  for (const flight of keyed(flights)) {
    const key = flightKey({ ...flight, day: flight.listDay });
    const existing = seen.get(key);
    if (!existing) { seen.set(key, { ...flight }); continue; }
    existing.paxNames = normalizePassengerNames([...existing.paxNames, ...flight.paxNames]);
    for (const field of ["airline", "departureName", "arrivalName", "pnr"]) existing[field] ||= flight[field];
  }
  return [...seen.values()];
}
