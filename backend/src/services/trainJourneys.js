// From an answer of Transitous to journeys of one or more trains, in the shape that the trains of a Trip are saved in.
import { utcToLocal } from "./localTime.js";

const SAME_STATION_KM = 1;
const BORDER_STOP_MS = 60 * 60 * 1000;
const hasNumber = (text) => /\d/.test(text || "");

export function distanceKm(a, b) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const h = Math.sin(rad(b.latitude - a.latitude) / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// What people call the train: "ICE 585". Some feeds only have the kind of train there, and the number apart.
export function trainNumber({ displayName, tripShortName }) {
  const name = String(displayName || "").trim();
  return !hasNumber(name) && hasNumber(tripShortName) ? `${name} ${tripShortName}`.trim() : name;
}

function readSide(side, place, time) {
  return {
    [`${side}StationName`]: place.name,
    [`${side}Country`]: null, // Transitous does not say; the station search does
    [`${side}Latitude`]: place.lat,
    [`${side}Longitude`]: place.lon,
    [`${side}Timezone`]: place.tz,
    [`${side}ScheduledLocal`]: utcToLocal(time, place.tz)
  };
}

// Two feeds can each have their part of one train, on both sides of a border.
function goesOn(last, next) {
  const wait = Date.parse(next.scheduledStartTime) - Date.parse(last.scheduledEndTime);
  const at = ({ lat, lon }) => ({ latitude: lat, longitude: lon });
  const otherNumber = last.tripShortName && next.tripShortName && last.tripShortName !== next.tripShortName;
  return hasNumber(trainNumber(last)) && trainNumber(last) === trainNumber(next) && !otherNumber
    && wait >= 0 && wait <= BORDER_STOP_MS && distanceKm(at(last.to), at(next.from)) <= SAME_STATION_KM;
}

function toTrain(parts) {
  const [first, last] = [parts[0], parts[parts.length - 1]];
  return {
    trainNumber: trainNumber(first),
    operator: first.agencyName || null,
    ...readSide("departure", first.from, first.scheduledStartTime),
    ...readSide("arrival", last.to, last.scheduledEndTime),
    providerTripIds: parts.map((part) => part.tripId).join("\n")
  };
}

export function toJourneys(answer) {
  const journeys = new Map();
  for (const { legs } of answer?.itineraries || []) {
    const rides = [];
    for (const leg of legs.filter(({ mode }) => mode !== "WALK")) {
      const current = rides[rides.length - 1];
      if (current && goesOn(current[current.length - 1], leg)) current.push(leg);
      else rides.push([leg]);
    }
    if (!rides.length) continue;
    const trains = rides.map(toTrain);
    const lastRide = rides[rides.length - 1];
    const minutes = (Date.parse(lastRide[lastRide.length - 1].scheduledEndTime) - Date.parse(rides[0][0].scheduledStartTime)) / 60000;
    const key = trains.map((train) => `${train.trainNumber} ${train.departureScheduledLocal}`).join(" | ");
    if (!journeys.has(key)) journeys.set(key, { minutes, trains });
  }
  return [...journeys.values()];
}
