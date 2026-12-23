// A train in the export: what the screens read, and what a backup brings back.
import { parseTrainBody } from "../routes/trainBody.js";

function side(row, name) {
  const at = (column) => row[`${name}_${column}`] ?? null;
  return { station: at("station_name"), country: at("country"), latitude: at("latitude"), longitude: at("longitude"), timezone: at("timezone"), scheduledLocal: at("scheduled_local") };
}

export function trainToRecord(row) {
  return {
    id: row.id,
    createdAt: row.created_at,
    paxNames: row.passenger_names,
    trainNumber: row.train_number,
    operator: row.operator,
    bookingReference: row.booking_reference,
    departure: side(row, "departure"),
    arrival: side(row, "arrival"),
    providerTripIds: row.provider_trip_ids,
    live: row.live_json ? JSON.parse(row.live_json) : null,
    liveAt: row.live_at
  };
}

// { value } or { error }, like the body of a new train. The live status is not taken: it is old by now.
export function recordToTrain(record) {
  const sides = ["departure", "arrival"].flatMap((name) => {
    const { station, country, latitude, longitude, timezone, scheduledLocal } = record?.[name] || {};
    return Object.entries({ StationName: station, Country: country, Latitude: latitude, Longitude: longitude, Timezone: timezone, ScheduledLocal: scheduledLocal })
      .map(([field, value]) => [`${name}${field}`, value]);
  });
  return parseTrainBody({ ...record, passengerNames: record?.paxNames, ...Object.fromEntries(sides) });
}
