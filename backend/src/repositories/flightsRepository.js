import { passengerNamesSql, withPassengerNames } from "./passengerNamesSql.js";
import { sharedTripAccessWhere } from "./sharedAccessSql.js";
import { buildTripRecordWrites, FLIGHT } from "./tripRecordWrites.js";

const FLIGHT_SELECT_COLUMNS = `fr.id, fr.trip_id, fr.created_by_user_id, fr.flight_number, fr.airline, fr.pnr,
  fr.departure_airport_name, fr.departure_airport_code, fr.departure_scheduled,
  fr.departure_scheduled_local, fr.departure_timezone,
  fr.arrival_airport_name, fr.arrival_airport_code, fr.arrival_scheduled,
  fr.arrival_scheduled_local, fr.arrival_timezone,
  fr.created_at, fr.updated_at,
  ${passengerNamesSql(FLIGHT, "fr")}`;

export function buildFlightsRepository({ pool, tripSharesRepository }) {
  async function listAccessible(userId) {
    const result = await pool.query(
      `SELECT
         ${FLIGHT_SELECT_COLUMNS}
       FROM flight_records fr
       JOIN trips t ON t.id = fr.trip_id
       WHERE ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$1" })}
       ORDER BY fr.trip_id, COALESCE(fr.departure_scheduled_local, fr.departure_scheduled, fr.created_at), fr.created_at`,
      [userId]
    );
    return withPassengerNames(result.rows);
  }

  async function listByTrip({ tripId, userId }) {
    const result = await pool.query(
      `SELECT
         ${FLIGHT_SELECT_COLUMNS}
       FROM flight_records fr
       JOIN trips t ON t.id = fr.trip_id
       WHERE fr.trip_id = $1
         AND ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$2" })}
       ORDER BY COALESCE(fr.departure_scheduled_local, fr.departure_scheduled, fr.created_at), fr.created_at`,
      [tripId, userId]
    );
    return withPassengerNames(result.rows);
  }

  async function findLatestRouteByNumber(flightNumber) {
    const result = await pool.query(
      `SELECT
         flight_number, airline,
         departure_airport_name, departure_airport_code, departure_timezone,
         arrival_airport_name, arrival_airport_code, arrival_timezone,
         updated_at, created_at
       FROM flight_records
       WHERE UPPER(flight_number) = UPPER($1)
       ORDER BY COALESCE(updated_at, created_at) DESC, created_at DESC
       LIMIT 1`,
      [flightNumber]
    );
    return result.rows[0] || null;
  }

  return {
    listAccessible,
    listByTrip,
    findLatestRouteByNumber,
    ...buildTripRecordWrites({ pool, tripSharesRepository }, FLIGHT)
  };
}
