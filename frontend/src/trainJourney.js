// A journey from the search: its row in the results, and the trains it becomes. Its trains have the
// fields of a new train; a feed gives each station a name and a location, but no country.
import { formatDuration } from "./connection.js";
import { esc } from "./html.js";
import { count, dayLabel } from "./rows.js";
import { distanceKm } from "./trainConnection.js";

const SAME_STATION_KM = 0.15; // King's Cross and St Pancras are 240 m apart
const NEARBY_KM = 1;

const stationOf = (train, side) => ({ name: train[`${side}StationName`], latitude: train[`${side}Latitude`], longitude: train[`${side}Longitude`] });
const isSame = (a, b, km = SAME_STATION_KM) => distanceKm(a, b) <= km;

// from, to: the stations the User chose. The search starts from a place, so a train can leave from another
// station nearby: it is saved with the name of its own one. stationAt(latitude, longitude) knows that name.
export async function completeJourney({ trains }, from, to, stationAt) {
  const asked = new Map();
  const nameAndCountry = async (station) => {
    const chosen = [from, to].find((other) => isSame(station, other));
    if (chosen) return chosen;
    const place = `${station.latitude},${station.longitude}`;
    if (!asked.has(place)) asked.set(place, Promise.resolve().then(() => stationAt(station.latitude, station.longitude)).catch(() => null));
    const known = await asked.get(place);
    return { name: known && isSame(station, known, NEARBY_KM) ? known.name : station.name, country: known?.country || null };
  };
  return Promise.all(trains.map(async (train) => {
    const [departure, arrival] = await Promise.all(["departure", "arrival"].map((side) => nameAndCountry(stationOf(train, side))));
    return { ...train, departureStationName: departure.name, departureCountry: departure.country, arrivalStationName: arrival.name, arrivalCountry: arrival.country };
  }));
}

const dayOf = (local) => local.slice(0, 10);

// search: { from, to, date } as it was asked.
export function journeyRow({ trains, minutes }, index, { from, to, date }) {
  const [first, last] = [trains[0], trains[trains.length - 1]];
  const [departs, arrives] = [first.departureScheduledLocal, last.arrivalScheduledLocal];
  const nights = Math.round((Date.parse(dayOf(arrives)) - Date.parse(dayOf(departs))) / 86400000);
  const changes = trains.slice(0, -1).map((train) => train.arrivalStationName);
  const [start, end] = [stationOf(first, "departure"), stationOf(last, "arrival")];
  const facts = [
    dayOf(departs) === date ? "" : dayLabel(dayOf(departs)), formatDuration(minutes),
    changes.length ? count(changes.length, "change") : "", ...changes,
    isSame(start, from) ? "" : `from ${start.name}`, isSame(end, to) ? "" : `to ${end.name}`
  ].filter(Boolean).join(", ");
  return `<button type="button" class="train-result" data-journey="${index}"><span class="train-times">${esc(departs.slice(11))} <i></i> ${esc(arrives.slice(11))}${nights > 0 ? ` <span class="day-shift">+${nights}</span>` : ""}</span>
<strong>${esc(trains.map((train) => train.trainNumber).join(", "))}</strong> <span class="hint">${esc(facts)}</span></button>`;
}
