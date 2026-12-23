// The live status of a saved train: what Transitous says now about the two stations where the User gets on and off.
import { localToUtc, utcToLocal } from "./localTime.js";
import { distanceKm } from "./trainJourneys.js";

const SAME_STATION_KM = 2; // feeds place a large station differently
const SEARCH_AHEAD_MS = 15 * 60 * 1000; // Transitous also walks to the platform
const UNKNOWN = { known: false, cancelled: false, departureLocal: null, departurePlatform: null, arrivalLocal: null, arrivalPlatform: null };

const placeOf = (row, side) => ({ latitude: row[`${side}_latitude`], longitude: row[`${side}_longitude`] });
export const hasPlaces = (row) => [placeOf(row, "departure"), placeOf(row, "arrival")].every(({ latitude }) => latitude !== null) && Boolean(row.departure_timezone);

function stopAt(leg, place) {
  const away = (stop) => distanceKm(place, { latitude: stop.lat, longitude: stop.lon });
  const [nearest] = [leg.from, ...(leg.intermediateStops || []), leg.to].sort((a, b) => away(a) - away(b));
  return away(nearest) <= SAME_STATION_KM ? nearest : null;
}

// legs: the whole ride of each part of the train. Null when it does not call at both stations.
export function readLive(row, legs) {
  if (!legs.length) return null;
  const [first, last] = [legs[0], legs[legs.length - 1]];
  const [getOn, getOff] = [stopAt(first, placeOf(row, "departure")), stopAt(last, placeOf(row, "arrival"))];
  if (!getOn || !getOff) return null;
  const local = (leg, time, stop) => (leg.realTime && time ? utcToLocal(time, stop.tz) : null);
  const cancelled = Boolean(getOn.cancelled || getOff.cancelled);
  return {
    known: Boolean(first.realTime || last.realTime || cancelled), // a cancelled train can have no other live data
    cancelled,
    departureLocal: local(first, getOn.departure, getOn),
    departurePlatform: getOn.track || null,
    arrivalLocal: local(last, getOff.arrival, getOff),
    arrivalPlatform: getOff.track || null
  };
}

// People type "585", "IC 585" or "ice585" for the ICE 585.
const digits = (number) => /\d+(?=\D*$)/.exec(number)?.[0].replace(/^0+/, "");

async function findTripIds(transitous, row) {
  const early = new Date(Date.parse(localToUtc(row.departure_scheduled_local, row.departure_timezone)) - SEARCH_AHEAD_MS);
  const [date, time] = utcToLocal(early, row.departure_timezone).split("T");
  const { journeys } = await transitous.searchTrains({ from: placeOf(row, "departure"), to: placeOf(row, "arrival"), date, time, timezone: row.departure_timezone });
  const number = digits(row.train_number);
  const same = journeys.flatMap(({ trains }) => trains)
    .find((train) => number && digits(train.trainNumber) === number && train.departureScheduledLocal === row.departure_scheduled_local);
  return same?.providerTripIds || "";
}

// { live, providerTripIds }. The ids are new when the old ones are out of date, or there were none.
export async function lookUpLive(transitous, row) {
  const ask = async (ids) => {
    const legs = await Promise.all(ids.split("\n").filter(Boolean).map((id) => transitous.tripLeg(id)));
    return legs.every(Boolean) ? readLive(row, legs) : null;
  };
  const known = await ask(row.provider_trip_ids || "");
  if (known) return { live: known, providerTripIds: row.provider_trip_ids };
  const found = await findTripIds(transitous, row);
  const live = await ask(found);
  return live ? { live, providerTripIds: found } : { live: UNKNOWN, providerTripIds: row.provider_trip_ids };
}
