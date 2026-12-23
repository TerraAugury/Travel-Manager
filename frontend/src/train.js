// A train in the shape of a Flight (see flight.js), with kind "train", for everything that shows both:
// flightNumber is the train's number, airline its operator and pnr the booking reference. A station has
// no code but a country, and a location if it was picked from the search. Its times are always local.
import { sideTimes } from "./flight.js";

function readSide(source, side) {
  const end = source?.[side]; // the export; the API has one column for each value
  const pick = (exported, column) => (end ? end[exported] : source?.[`${side}_${column}`]) ?? null;
  return {
    [`${side}Code`]: "",
    [`${side}Name`]: String(pick("station", "station_name") || "").trim(),
    [`${side}Country`]: pick("country", "country"),
    [`${side}Latitude`]: pick("latitude", "latitude"),
    [`${side}Longitude`]: pick("longitude", "longitude"),
    ...sideTimes(side, { storedLocal: pick("scheduledLocal", "scheduled_local"), timeZone: pick("timezone", "timezone") })
  };
}

export function toTrain(source, tripId = "") {
  const { departureDay: day, ...departure } = readSide(source, "departure");
  const names = source?.paxNames || source?.passenger_names || [];
  const live = source?.live || source?.live_json || null;
  return {
    kind: "train",
    id: String(source?.id || ""),
    tripId: String(tripId || ""),
    flightNumber: String(source?.trainNumber || source?.train_number || "").trim(),
    airline: String(source?.operator || "").trim(),
    pnr: String(source?.bookingReference || source?.booking_reference || "").trim(),
    passengers: [...new Set(names.map((name) => String(name || "").trim()).filter(Boolean))],
    ...departure,
    ...readSide(source, "arrival"),
    day,
    listDay: day,
    providerTripIds: source?.providerTripIds || source?.provider_trip_ids || null,
    live: typeof live === "string" ? JSON.parse(live) : live,
    liveAt: source?.liveAt || source?.live_at || null
  };
}
