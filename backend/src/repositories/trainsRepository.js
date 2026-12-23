import { passengerNamesSql, withPassengerNames } from "./passengerNamesSql.js";
import { sharedTripAccessWhere } from "./sharedAccessSql.js";
import { buildTripRecordWrites, recordColumns, TRAIN } from "./tripRecordWrites.js";

const TRAIN_COLUMNS = `${recordColumns(TRAIN).map((column) => `tr.${column}`).join(", ")}, ${passengerNamesSql(TRAIN, "tr")}`;

export function buildTrainsRepository({ pool, tripSharesRepository }) {
  async function listAccessible(userId) {
    const result = await pool.query(
      `SELECT ${TRAIN_COLUMNS}
       FROM train_records tr
       JOIN trips t ON t.id = tr.trip_id
       WHERE ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$1" })}
       ORDER BY tr.trip_id, tr.departure_scheduled_local, tr.created_at`,
      [userId]
    );
    return withPassengerNames(result.rows);
  }

  async function listByTrip({ tripId, userId }) {
    const result = await pool.query(
      `SELECT ${TRAIN_COLUMNS}
       FROM train_records tr
       JOIN trips t ON t.id = tr.trip_id
       WHERE tr.trip_id = $1
         AND ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$2" })}
       ORDER BY tr.departure_scheduled_local, tr.created_at`,
      [tripId, userId]
    );
    return withPassengerNames(result.rows);
  }

  // Not an edit by a User, so updated_at stays. Only if it is still the ride that `row` was read from: someone may
  // have corrected it meanwhile. Someone else's refresh may have stored other ids. Returns whether it was saved.
  async function saveLive(row, { live, liveAt, providerTripIds }) {
    const columns = Object.keys(TRAIN.columns).filter((column) => column === "train_number" || /^(departure|arrival)_/.test(column));
    const unchanged = columns.map((column, i) => `${column} IS $${i + 5}`).join(" AND ");
    const result = await pool.query(
      `UPDATE train_records SET live_json = $2, live_at = $3, provider_trip_ids = $4 WHERE id = $1 AND ${unchanged} RETURNING id`,
      [row.id, JSON.stringify(live), liveAt, providerTripIds, ...columns.map((column) => row[column])]
    );
    return result.rows.length > 0;
  }

  return { listAccessible, listByTrip, saveLive, ...buildTripRecordWrites({ pool, tripSharesRepository }, TRAIN) };
}
