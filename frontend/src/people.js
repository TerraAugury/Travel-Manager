// One colour per Passenger, the same on every screen.
import { esc } from "./html.js";

export const PERSON_COLOURS = 8; // --person-1 ... --person-8 in tokens.css
const numbers = new Map(); // name -> 1, 2, 3, ... in order of first appearance
const uses = new Map(); // name in lower case -> how many flights, trains and hotels
const usesOf = (name) => uses.get(name.toLowerCase()) || 0;

// Takes the exported Trips. By creation time, so that adding a flight never changes a colour;
// records of one import share that time, and their ids keep those in a fixed order.
export function setPeople(trips) {
  numbers.clear();
  uses.clear();
  const age = ({ createdAt, id }) => `${createdAt || ""} ${id || ""}`;
  const records = trips.flatMap((trip) => [...(trip?.records || []), ...(trip?.trains || []), ...(trip?.hotels || [])]);
  for (const { paxNames } of records.sort((a, b) => (age(a) < age(b) ? -1 : 1))) {
    for (const name of (Array.isArray(paxNames) ? paxNames : []).map((raw) => String(raw || "").trim())) {
      if (name && !numbers.has(name)) numbers.set(name, numbers.size + 1);
      uses.set(name.toLowerCase(), usesOf(name) + 1);
    }
  }
}

export const peopleNames = () => [...numbers.keys()];

// For sorting names to choose from: the most used first, then by alphabet.
export const byUse = (a, b) => usesOf(b) - usesOf(a) || a.localeCompare(b);

// A CSS value, e.g. "var(--person-3)". Grey for a name that is not in the exported Trips.
export function personColour(name) {
  const number = numbers.get(name);
  return number ? `var(--person-${((number - 1) % PERSON_COLOURS) + 1})` : "var(--text-secondary)";
}

export function passengerChip(name) {
  return `<span style="--person:${personColour(name)}" class="passenger-chip">${esc(name)}</span>`;
}
