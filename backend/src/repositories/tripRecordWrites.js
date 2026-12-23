import crypto from "node:crypto";
import { correctSameFlight } from "./sameFlight.js";

// Database column -> input field, for the three kinds of record a Trip holds.
export const FLIGHT = {
  table: "flight_records",
  linkTable: "flight_passengers",
  linkColumn: "flight_record_id",
  corrections: correctSameFlight, // what an update also changes in other records
  columns: {
    flight_number: "flightNumber",
    airline: "airline",
    pnr: "pnr",
    departure_airport_name: "departureAirportName",
    departure_airport_code: "departureAirportCode",
    departure_scheduled: "departureScheduled",
    departure_scheduled_local: "departureScheduledLocal",
    departure_timezone: "departureTimezone",
    arrival_airport_name: "arrivalAirportName",
    arrival_airport_code: "arrivalAirportCode",
    arrival_scheduled: "arrivalScheduled",
    arrival_scheduled_local: "arrivalScheduledLocal",
    arrival_timezone: "arrivalTimezone"
  }
};

export const HOTEL = {
  table: "hotel_records",
  linkTable: "hotel_passengers",
  linkColumn: "hotel_record_id",
  columns: {
    hotel_name: "hotelName",
    confirmation_id: "confirmationId",
    check_in_date: "checkInDate",
    check_out_date: "checkOutDate",
    pax_count: "paxCount",
    payment_type: "paymentType"
  }
};

export const TRAIN = {
  table: "train_records",
  linkTable: "train_passengers",
  linkColumn: "train_record_id",
  cleared: ["live_json", "live_at"], // no longer true of an edited train
  columns: {
    train_number: "trainNumber",
    operator: "operator",
    booking_reference: "bookingReference",
    departure_station_name: "departureStationName",
    departure_country: "departureCountry",
    departure_latitude: "departureLatitude",
    departure_longitude: "departureLongitude",
    departure_timezone: "departureTimezone",
    departure_scheduled_local: "departureScheduledLocal",
    arrival_station_name: "arrivalStationName",
    arrival_country: "arrivalCountry",
    arrival_latitude: "arrivalLatitude",
    arrival_longitude: "arrivalLongitude",
    arrival_timezone: "arrivalTimezone",
    arrival_scheduled_local: "arrivalScheduledLocal",
    provider_trip_ids: "providerTripIds"
  }
};

export const recordColumns = (kind) =>
  ["id", "trip_id", "created_by_user_id", ...Object.keys(kind.columns), ...(kind.cleared || []), "created_at", "updated_at"];
const returning = (kind) => `RETURNING ${recordColumns(kind).join(", ")}`;
const values = (kind, input) => Object.values(kind.columns).map((field) => input[field]);

// A batch cannot read a result between statements, so the links find each
// Passenger by name. The latest spelling of a name wins, for every Trip.
function passengerStatements({ linkTable, linkColumn }, { id, tripId, passengerNames }) {
  return passengerNames.flatMap((name) => [
    {
      sql: `INSERT INTO passengers (id, name) VALUES ($1, $2)
            ON CONFLICT(name COLLATE NOCASE) DO UPDATE SET name = excluded.name`,
      params: [crypto.randomUUID(), name]
    },
    ...[["trip_passengers", "trip_id", tripId], [linkTable, linkColumn, id]].map(([table, column, leftId]) => ({
      sql: `INSERT INTO ${table} (${column}, passenger_id)
            SELECT $1, id FROM passengers WHERE name = $2 COLLATE NOCASE
            ON CONFLICT DO NOTHING`,
      params: [leftId, name]
    }))
  ]);
}

// Takes Passengers without a flight, train or hotel left in the Trip off the Trip.
function pruneStatement(tripId) {
  return {
    sql: `DELETE FROM trip_passengers WHERE trip_id = $1 AND passenger_id NOT IN (
            SELECT fp.passenger_id FROM flight_passengers fp
            JOIN flight_records fr ON fr.id = fp.flight_record_id WHERE fr.trip_id = $1
            UNION
            SELECT hp.passenger_id FROM hotel_passengers hp
            JOIN hotel_records hr ON hr.id = hp.hotel_record_id WHERE hr.trip_id = $1
            UNION
            SELECT tp.passenger_id FROM train_passengers tp
            JOIN train_records tr ON tr.id = tp.train_record_id WHERE tr.trip_id = $1
          )`,
    params: [tripId]
  };
}

// The first statement returns the new row.
export function createStatements(kind, input) {
  const record = { ...input, id: crypto.randomUUID() };
  const params = [record.id, record.tripId, record.userId, ...values(kind, record)];
  return [
    {
      sql: `INSERT INTO ${kind.table} (id, trip_id, created_by_user_id, ${Object.keys(kind.columns).join(", ")})
            VALUES (${params.map((_, i) => `$${i + 1}`).join(", ")}) ${returning(kind)}`,
      params
    },
    ...passengerStatements(kind, record)
  ];
}

// Every write of a flight, train or hotel in a Trip. Each checks that the User may
// co-edit the Trip and that the record is in it, then runs as one transaction.
// A failed check gives null (create, update) or false (remove).
export function buildTripRecordWrites({ pool, tripSharesRepository }, kind) {
  // The saved row, or null.
  async function find({ id, tripId, userId }) {
    if (!(await tripSharesRepository.hasAccess(userId, tripId))) return null;
    const found = await pool.query(`SELECT * FROM ${kind.table} WHERE id = $1 AND trip_id = $2`, [id, tripId]);
    return found.rows[0] || null;
  }

  // The new rows, in the order of `records`: all of them, or none.
  async function createAll({ tripId, userId, records }) {
    if (!(await tripSharesRepository.hasAccess(userId, tripId))) return null;
    const statements = records.map((record) => createStatements(kind, { ...record, tripId, userId }));
    const results = await pool.batch(statements.flat());
    let first = 0;
    return records.map(({ passengerNames }, i) => {
      const [row] = results[first].rows;
      first += statements[i].length;
      return { ...row, passenger_names: passengerNames };
    });
  }

  async function create({ tripId, userId, ...record }) {
    return (await createAll({ tripId, userId, records: [record] }))?.[0] || null;
  }

  async function update(input) {
    const before = await find(input);
    if (!before) return null;
    // What the User left as the form showed it stays as it is saved now: the form may be out of date.
    const untouched = (field) => input.seen && (input.seen[field] ?? null) === (input[field] ?? null);
    const after = Object.fromEntries(Object.entries(kind.columns).map(([column, field]) => [column, untouched(field) ? before[column] : input[field] ?? null]));
    const set = [...Object.keys(kind.columns).map((column, i) => `${column} = $${i + 3}`), ...(kind.cleared || []).map((column) => `${column} = NULL`)].join(", ");
    const [{ rows }] = await pool.batch([
      {
        sql: `UPDATE ${kind.table} SET ${set}, updated_at = datetime('now')
              WHERE id = $1 AND trip_id = $2 ${returning(kind)}`,
        params: [input.id, input.tripId, ...Object.values(after)]
      },
      { sql: `DELETE FROM ${kind.linkTable} WHERE ${kind.linkColumn} = $1`, params: [input.id] },
      ...passengerStatements(kind, input),
      pruneStatement(input.tripId),
      ...(kind.corrections?.({ ...input, before, after }) || [])
    ]);
    return rows[0] ? { ...rows[0], passenger_names: input.passengerNames } : null;
  }

  async function remove({ id, tripId, userId }) {
    if (!(await find({ id, tripId, userId }))) return false;
    const [removed] = await pool.batch([
      { sql: `DELETE FROM ${kind.table} WHERE id = $1 AND trip_id = $2`, params: [id, tripId] },
      pruneStatement(tripId)
    ]);
    return removed.rowCount > 0;
  }

  return { find, create, createAll, update, remove };
}
