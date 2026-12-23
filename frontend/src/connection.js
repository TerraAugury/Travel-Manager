import { compareFlights, elapsed } from "./flight.js";
import { trainFollows } from "./trainConnection.js";

const DAY_MINUTES = 24 * 60;

// THE RULE for a Connection of flights, as in GLOSSARY.md, for one Passenger under one PNR: the next flight
// leaves within 24 hours, from the airport where the last one landed, and not back to where they were.
function follows(chain, next) {
  const last = chain[chain.length - 1];
  const wait = elapsed(last, last.arrivalLocal ? "arrival" : "departure", next, "departure");
  const sameAirport = !last.arrivalCode || !next.departureCode || last.arrivalCode === next.departureCode;
  const back = next.arrivalCode && chain.some((flight) => flight.departureCode === next.arrivalCode);
  return wait !== null && wait >= 0 && wait <= DAY_MINUTES && sameAirport && !back;
}

// The Connections of each Passenger: { flights, passengers }, all flights or all trains, in the order they leave. Passengers
// on exactly the same flights share one, so people may also part or meet under one PNR.
export function connections(flights) {
  const found = new Map();
  const sorted = [...flights].sort(compareFlights);
  for (const name of new Set(sorted.flatMap((flight) => flight.passengers))) {
    const chains = [];
    const current = new Map(); // kind and PNR -> the chain that may still go on
    for (const flight of sorted) {
      const isTrain = flight.kind === "train"; // often without a booking reference
      if ((!flight.pnr && !isTrain) || !flight.passengers.includes(name)) continue;
      const booking = `${isTrain ? "train" : "flight"} ${flight.pnr}`;
      const chain = current.get(booking);
      if (chain && (isTrain ? trainFollows : follows)(chain, flight)) chain.push(flight);
      else current.set(booking, chains[chains.push([flight]) - 1]);
    }
    for (const chain of chains.filter(({ length }) => length > 1)) {
      const key = chain.map(({ id }) => id).join(" ");
      if (found.has(key)) found.get(key).passengers.push(name);
      else found.set(key, { flights: chain, passengers: [name] });
    }
  }
  return [...found.values()];
}

export function formatDuration(minutes) {
  if (!(minutes > 0)) return "";
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

// Its duration, from the first departure to the last arrival, and its Layovers.
export function describeConnection(flights) {
  const first = flights[0];
  const last = flights[flights.length - 1];
  return {
    duration: formatDuration(elapsed(first, "departure", last, last.arrivalLocal ? "arrival" : "departure")),
    layovers: flights.slice(1).map((next, i) => ({
      duration: formatDuration(elapsed(flights[i], flights[i].arrivalLocal ? "arrival" : "departure", next, "departure")),
      code: flights[i].arrivalCode || (flights[i].kind === "train" && flights[i].arrivalName) || "?",
      airport: flights[i].arrivalName || flights[i].arrivalCode || "transfer airport"
    }))
  };
}
