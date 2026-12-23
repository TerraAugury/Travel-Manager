// Trains for the tests, as the API gives them and as the export has them.
const PLACES = {
  "Hamburg Hbf": ["DE", 53.5527, 10.0069, "Europe/Berlin"], "Berlin Südkreuz": ["DE", 52.475, 13.365, "Europe/Berlin"], "München Hbf": ["DE", 48.1405, 11.5583, "Europe/Berlin"],
  "Zürich HB": ["CH", 47.3779, 8.5403, "Europe/Zurich"], "Milano Centrale": ["IT", 45.4857, 9.2039, "Europe/Rome"], "Roma Termini": ["IT", 41.901, 12.5018, "Europe/Rome"],
  "Lille Europe": ["FR", 50.6392, 3.0755, "Europe/Paris"], "Paris Nord": ["FR", 48.8809, 2.3553, "Europe/Paris"], "Paris Gare de Lyon": ["FR", 48.8449, 2.3735, "Europe/Paris"],
  "Marseille Saint-Charles": ["FR", 43.3027, 5.3805, "Europe/Paris"], "London St Pancras": ["GB", 51.5319, -0.1264, "Europe/London"],
  "Wien Hbf": ["AT", 48.185, 16.376, "Europe/Zurich"], "Lyon Part Dieu": ["FR", 45.7605, 4.8597, "Europe/Paris"]
};

function side(name, station, time) {
  const [country, latitude, longitude, timezone] = PLACES[station] || ["FR", null, null, null];
  return Object.fromEntries(Object.entries({ station_name: station, country, latitude, longitude, timezone, scheduled_local: time || null }).map(([key, value]) => [`${name}_${key}`, value]));
}

// trainRow("ICE 585", ["Hamburg Hbf", "2026-06-18T09:01"], ["München Hbf", "2026-06-18T14:41"], ["Anna"], { booking_reference: "R1" })
export function trainRow(number, [from, departs], [to, arrives], passengers = [], more = {}) {
  return {
    id: `${number} ${departs} ${passengers}`, trip_id: "t1", train_number: number, operator: "DB", booking_reference: null, passenger_names: passengers,
    ...side("departure", from, departs), ...side("arrival", to, arrives), provider_trip_ids: null, live_json: null, live_at: null, created_at: "2026-01-01 08:00:00", ...more
  };
}

export function trainRecord(row) {
  const end = (name) => ({ station: row[`${name}_station_name`], country: row[`${name}_country`], latitude: row[`${name}_latitude`], longitude: row[`${name}_longitude`], timezone: row[`${name}_timezone`], scheduledLocal: row[`${name}_scheduled_local`] });
  return {
    id: row.id, createdAt: row.created_at, paxNames: row.passenger_names, trainNumber: row.train_number, operator: row.operator, bookingReference: row.booking_reference,
    departure: end("departure"), arrival: end("arrival"), providerTripIds: row.provider_trip_ids, live: row.live_json && JSON.parse(row.live_json), liveAt: row.live_at
  };
}
