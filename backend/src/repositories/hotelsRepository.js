import { passengerNamesSql, withPassengerNames } from "./passengerNamesSql.js";
import { sharedTripAccessWhere } from "./sharedAccessSql.js";
import { buildTripRecordWrites, HOTEL } from "./tripRecordWrites.js";

const HOTEL_COLUMNS = `hr.id, hr.trip_id, hr.created_by_user_id, hr.hotel_name, hr.confirmation_id,
  hr.check_in_date, hr.check_out_date, hr.pax_count, hr.payment_type,
  hr.created_at, hr.updated_at,
  ${passengerNamesSql(HOTEL, "hr")}`;

export function buildHotelsRepository({ pool, tripSharesRepository }) {
  async function listAccessibleNames(userId) {
    const result = await pool.query(
      `SELECT
         MIN(TRIM(hr.hotel_name)) AS hotel_name
       FROM hotel_records hr
       JOIN trips t ON t.id = hr.trip_id
       WHERE ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$1" })}
         AND TRIM(COALESCE(hr.hotel_name, '')) <> ''
       GROUP BY LOWER(TRIM(hr.hotel_name))
       ORDER BY LOWER(TRIM(hr.hotel_name)), MIN(TRIM(hr.hotel_name))`,
      [userId]
    );
    return result.rows.map((row) => row.hotel_name).filter(Boolean);
  }

  async function listAccessible(userId) {
    const result = await pool.query(
      `SELECT
         ${HOTEL_COLUMNS}
       FROM hotel_records hr
       JOIN trips t ON t.id = hr.trip_id
       WHERE ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$1" })}
       ORDER BY hr.trip_id, hr.check_in_date, hr.created_at`,
      [userId]
    );
    return withPassengerNames(result.rows);
  }

  async function listByTrip({ tripId, userId }) {
    const result = await pool.query(
      `SELECT
         ${HOTEL_COLUMNS}
       FROM hotel_records hr
       JOIN trips t ON t.id = hr.trip_id
       WHERE hr.trip_id = $1
         AND ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$2" })}
       ORDER BY hr.check_in_date, hr.created_at`,
      [tripId, userId]
    );
    return withPassengerNames(result.rows);
  }

  return {
    listAccessibleNames,
    listAccessible,
    listByTrip,
    ...buildTripRecordWrites({ pool, tripSharesRepository }, HOTEL)
  };
}
