import { flightKey, keyed } from "../passes.js";
import { toFlight } from "../flight.js";
import { toTrain } from "../train.js";
import { passengerChip } from "../people.js";
import { count } from "../rows.js";

// Trains only where there are any.
const travelled = (flights, trains) => [count(flights, "flight"), trains && count(trains, "train")].filter(Boolean).join(", ");

function toDate(value) {
  const d = new Date(value || "");
  return Number.isNaN(d.getTime()) ? null : d;
}

function hotelNights(hotel) {
  const inDate = toDate(hotel?.checkInDate);
  const outDate = toDate(hotel?.checkOutDate);
  if (!inDate || !outDate) return 0;
  const ms = outDate.getTime() - inDate.getTime();
  return Math.max(0, Math.round(ms / 86400000));
}

function collectStats(trips) {
  let totalTrips = 0;
  const [flown, ridden] = [new Set(), new Set()]; // a flight under two PNRs is one flight
  let totalNights = 0;
  const paxStats = new Map();
  const legs = keyed((Array.isArray(trips) ? trips : []).flatMap((trip) => [...(trip?.records || []).map((record) => toFlight(record, trip.id)), ...(trip?.trains || []).map((record) => toTrain(record, trip.id))]));
  for (const leg of legs) {
    const [key, isTrain] = [flightKey(leg), leg.kind === "train"];
    (isTrain ? ridden : flown).add(key);
    for (const name of leg.passengers) {
      if (!paxStats.has(name)) paxStats.set(name, { flights: new Set(), trains: new Set(), trips: new Set() });
      const item = paxStats.get(name);
      item[isTrain ? "trains" : "flights"].add(key);
      if (leg.tripId) item.trips.add(leg.tripId);
    }
  }
  for (const trip of Array.isArray(trips) ? trips : []) {
    totalTrips += 1;
    for (const hotel of Array.isArray(trip?.hotels) ? trip.hotels : []) {
      totalNights += hotelNights(hotel);
    }
  }
  const passengers = Array.from(paxStats.entries())
    .map(([name, data]) => ({ name, flights: data.flights.size, trains: data.trains.size, tripCount: data.trips.size }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { totalTrips, totalFlights: flown.size, totalTrains: ridden.size, totalNights, passengers };
}

export function renderAllTripsDetails(allTrips, statsEl, paxEl, emptyEl) {
  if (!statsEl || !paxEl || !emptyEl) return;
  const hasData = Array.isArray(allTrips) && allTrips.length > 0;
  if (!hasData) {
    statsEl.classList.add("hidden");
    paxEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    return;
  }

  const stats = collectStats(allTrips);
  emptyEl.classList.add("hidden");
  statsEl.classList.remove("hidden");
  paxEl.classList.remove("hidden");

  statsEl.innerHTML = `<p class="hint">${count(stats.totalTrips, "trip")}, ${travelled(stats.totalFlights, stats.totalTrains)}, ${count(stats.totalNights, "hotel night")}</p>`;
  paxEl.innerHTML = stats.passengers.map(({ name, tripCount, flights, trains }) => `<p class="stats-row">${passengerChip(name)} <span class="hint">${count(tripCount, "trip")}, ${travelled(flights, trains)}</span></p>`).join("");
}
