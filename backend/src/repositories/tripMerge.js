import { clock, compact } from "./sameFlight.js";

// Details a combined flight takes from the other entry when it has none itself.
// Columns that only make sense together are taken together.
const DETAILS = [
  ["pnr"], ["airline"], ["departure_airport_name"], ["departure_timezone"],
  ["arrival_airport_name", "arrival_airport_code"],
  ["arrival_scheduled", "arrival_scheduled_local", "arrival_timezone"]
];

// As flightKey() in frontend/src/passes.js, but one entry may lack the arrival airport: it then takes
// the other's. Different PNRs are different bookings: combining them would lose one.
function isSameFlight(a, b) {
  const [departs, other] = [a, b].map((flight) => clock(flight, "departure"));
  const airportsKnown = [a, b].every((flight) => flight.departure_airport_code && flight.arrival_airport_code);
  const sameOrMissing = (column) => !a[column] || !b[column] || compact(a[column]) === compact(b[column]);
  return departs !== "" && (airportsKnown ? departs.slice(0, 10) === other.slice(0, 10) : departs === other)
    && compact(a.flight_number) === compact(b.flight_number)
    && compact(a.departure_airport_code) === compact(b.departure_airport_code)
    && sameOrMissing("arrival_airport_code") && sameOrMissing("pnr");
}

function combineStatements(kept, other) {
  const taken = DETAILS.filter((columns) => columns.every((column) => !kept[column])).flat().filter((column) => other[column]);
  for (const column of taken) kept[column] = other[column]; // the next entry is compared with the result
  const set = taken.map((column, i) => `${column} = $${i + 2}, `).join("");
  return [
    {
      sql: `UPDATE flight_records SET ${set}updated_at = datetime('now') WHERE id = $1`,
      params: [kept.id, ...taken.map((column) => other[column])]
    },
    {
      sql: `INSERT INTO flight_passengers (flight_record_id, passenger_id)
            SELECT $1, passenger_id FROM flight_passengers WHERE flight_record_id = $2
            ON CONFLICT DO NOTHING`,
      params: [kept.id, other.id]
    },
    { sql: "DELETE FROM flight_records WHERE id = $1", params: [other.id] }
  ];
}

export function buildTripMerge({ pool, tripsRepository }) {
  // Moves everything of the source Trip into the target Trip and deletes the source,
  // as one transaction. Returns the target, or null unless the User owns both.
  return async function mergeTrips({ targetId, sourceId, ownerUserId }) {
    const owned = await pool.query(
      "SELECT id, notes, start_date, end_date FROM trips WHERE id IN ($1, $2) AND owner_user_id = $3",
      [targetId, sourceId, ownerUserId]
    );
    const trips = [targetId, sourceId].map((id) => owned.rows.find((row) => row.id === id));
    if (!trips.every(Boolean)) return null;

    const notes = trips.map((trip) => trip.notes).filter(Boolean).join("\n\n") || null;
    // Dates set by hand must cover both Trips; otherwise they follow from the flights, trains and hotels.
    const shown = await Promise.all(trips.map((trip) => tripsRepository.getById(trip.id, ownerUserId)));
    const days = shown.flatMap((trip) => [trip?.start_date, trip?.end_date]).filter(Boolean).sort();
    const startDate = trips.some((trip) => trip.start_date) ? days[0] : null;
    const endDate = trips.some((trip) => trip.end_date) ? days.at(-1) : null;

    const { rows } = await pool.query(
      "SELECT * FROM flight_records WHERE trip_id IN ($1, $2) ORDER BY created_at, id",
      [targetId, sourceId]
    );
    const kept = rows.filter((flight) => flight.trip_id === targetId);
    const combined = rows.filter((flight) => flight.trip_id === sourceId).flatMap((flight) => {
      const same = kept.find((other) => isSameFlight(other, flight));
      return same ? combineStatements(same, flight) : [];
    });

    const move = [targetId, sourceId];
    await pool.batch([
      ...combined,
      { sql: "UPDATE flight_records SET trip_id = $1 WHERE trip_id = $2", params: move },
      { sql: "UPDATE train_records SET trip_id = $1 WHERE trip_id = $2", params: move },
      { sql: "UPDATE hotel_records SET trip_id = $1 WHERE trip_id = $2", params: move },
      {
        sql: `INSERT INTO trip_passengers (trip_id, passenger_id)
              SELECT $1, passenger_id FROM trip_passengers WHERE trip_id = $2
              ON CONFLICT DO NOTHING`,
        params: move
      },
      // A person with a Share of both Trips keeps one; the other goes with the source.
      { sql: "UPDATE OR IGNORE trip_shares SET trip_id = $1 WHERE trip_id = $2", params: move },
      {
        sql: `UPDATE trips SET notes = $2, start_date = $3, end_date = $4, updated_at = datetime('now')
              WHERE id = $1`,
        params: [targetId, notes, startDate, endDate]
      },
      { sql: "DELETE FROM trips WHERE id = $1", params: [sourceId] }
    ]);
    return tripsRepository.getById(targetId, ownerUserId);
  };
}
