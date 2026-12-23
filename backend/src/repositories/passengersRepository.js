import { sharedTripAccessWhere } from "./sharedAccessSql.js";

export function buildPassengersRepository({ pool }) {
  async function listByTrip({ tripId, ownerUserId }) {
    const result = await pool.query(
      `SELECT p.id, p.name
       FROM trip_passengers tp
       JOIN trips t ON t.id = tp.trip_id
       JOIN passengers p ON p.id = tp.passenger_id
       WHERE tp.trip_id = $1
         AND ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$2" })}
       ORDER BY LOWER(p.name)`,
      [tripId, ownerUserId]
    );
    return result.rows;
  }

  return { listByTrip };
}
