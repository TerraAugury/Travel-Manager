// The one place that talks to Transitous (https://transitous.org/api/), a free service of volunteers.
// Its rules: for open-source, non-commercial apps, with a contact in every request and a link to its sources.
import { localToUtc } from "./localTime.js";
import { distanceKm, toJourneys } from "./trainJourneys.js";

const BASE = "https://api.transitous.org/api/";
const RAIL = ["HIGHSPEED_RAIL", "LONG_DISTANCE", "NIGHT_RAIL", "REGIONAL_FAST_RAIL", "REGIONAL_RAIL"];
const TIMEOUT_MS = 10000;
const MAX_STATIONS = 8;
const UNAVAILABLE = { status: 502, message: "The train service did not answer. Try again, or enter the train by hand." };

const place = ({ latitude, longitude }) => `${latitude},${longitude}`;
const hasTrains = ({ modes }) => (modes || []).some((mode) => RAIL.includes(mode));
const toStation = ({ name, country, lat, lon, tz }) => ({ name, country: country || null, latitude: lat, longitude: lon, timezone: tz || null });

export function buildTransitous({ contact, fetchFn = fetch }) {
  // read(answer) makes the result, so that an answer of another shape is a failure of the service too.
  async function ask(path, params, read, whenUnknown) {
    let response = null;
    try {
      response = await fetchFn(`${BASE}${path}?${new URLSearchParams(params)}`, {
        headers: { "User-Agent": `TravelManager/1.0 (${contact})` },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (whenUnknown !== undefined && [400, 404].includes(response.status)) return whenUnknown;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return read(await response.json());
    } catch (error) {
      console.error(`Transitous ${path} failed:`, response?.status || error?.name); // nothing more: it could say where people go
      throw { ...UNAVAILABLE };
    }
  }

  return {
    findStations: (text) => ask("v1/geocode", { text, type: "STOP", mode: RAIL.join(",") }, (stops) => {
      const stations = new Map();
      for (const stop of stops.filter(hasTrains)) {
        const key = `${stop.name} ${stop.country}`;
        if (!stations.has(key)) stations.set(key, toStation(stop));
      }
      return [...stations.values()].slice(0, MAX_STATIONS);
    }),

    stationAt: (latitude, longitude) => ask("v1/reverse-geocode", { place: place({ latitude, longitude }), type: "STOP" }, (stops) => {
      const away = (stop) => distanceKm({ latitude, longitude }, { latitude: stop.lat, longitude: stop.lon });
      const nearest = [...stops].sort((a, b) => hasTrains(b) - hasTrains(a) || away(a) - away(b))[0];
      return nearest ? toStation(nearest) : null;
    }),

    searchTrains: ({ from, to, date, time, timezone, cursor }) => ask("v5/plan", {
      fromPlace: place(from),
      toPlace: place(to),
      time: localToUtc(`${date}T${time}`, timezone),
      numItineraries: "6",
      transitModes: RAIL.join(","),
      ...(cursor && { pageCursor: cursor })
    }, (answer) => ({ journeys: toJourneys(answer), later: answer.nextPageCursor || null })),

    // The whole ride of one train with all its stops, or null when Transitous no longer knows the id.
    tripLeg: (tripId) => ask("v5/trip", { tripId }, (answer) => answer.legs[0], null)
  };
}
