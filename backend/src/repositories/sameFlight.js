// One flight can be saved several times: under two PNRs, or in two Trips. Its times belong to the
// flight and not to a Passenger, so correcting one saved flight corrects the others too.
// Which saved flights are the same one: as flightKey() in frontend/src/passes.js.
import { sharedTripAccessWhere } from "./sharedAccessSql.js";

const HALF_A_DAY = 12 * 60 * 60 * 1000;
const FACTS = ["airline", "departure_airport_name", "departure_airport_code", "arrival_airport_name", "arrival_airport_code"];

export const compact = (value) => String(value || "").replace(/\s+/g, "").toUpperCase();
export const clock = (row, side) => String(row[`${side}_scheduled_local`] || row[`${side}_scheduled`] || "").slice(0, 16);

// Another number, airport or day is not a correction: these Passengers now take another flight.
// A new time after midnight is one; the same number flies again only a day later.
function isCorrection(before, after) {
  const sameAirport = (side) => [compact(after[`${side}_airport_code`]), ""].includes(compact(before[`${side}_airport_code`]));
  const moved = Date.parse(`${clock(after, "departure")}Z`) - Date.parse(`${clock(before, "departure")}Z`);
  return compact(before.flight_number) === compact(after.flight_number)
    && sameAirport("departure") && sameAirport("arrival") && Math.abs(moved) < HALF_A_DAY;
}

// Only what the User changed: the rest may be older here than in the other saved flights.
// An emptied detail is not a correction: the others may still know it.
function changes(before, after) {
  const changed = FACTS.filter((column) => after[column] && before[column] !== after[column]);
  for (const side of ["departure", "arrival"]) {
    if (clock(after, side) && clock(before, side) !== clock(after, side)) changed.push(`${side}_scheduled`, `${side}_scheduled_local`);
    const zone = `${side}_timezone`;
    if (after[zone] && after[zone] !== before[zone]) changed.push(zone);
  }
  return changed;
}

// The statements that bring a correction to the same flight in every Trip the User may edit.
// before, after: the saved row and its new values, by column. seen: what the form showed. An app that
// does not send it may be out of date, so what it sends corrects no other flight.
export function correctSameFlight({ id, userId, seen, before, after }) {
  if (!seen || !isCorrection(before, after)) return [];
  const columns = changes(before, after);
  if (!columns.length) return [];
  const params = [id, userId, compact(before.flight_number), clock(before, "departure").slice(0, 10), compact(before.departure_airport_code), compact(before.arrival_airport_code)];
  const add = (value) => `$${params.push(value)}`;
  const set = columns.map((column) => `${column} = ${add(after[column])}`).join(", ");
  const departs = "COALESCE(departure_scheduled_local, departure_scheduled)";
  const airportsKnown = before.departure_airport_code && before.arrival_airport_code;
  return [{
    sql: `UPDATE flight_records SET ${set}, updated_at = datetime('now')
          WHERE id <> $1
            AND trip_id IN (SELECT t.id FROM trips t WHERE ${sharedTripAccessWhere({ tripAlias: "t", userParam: "$2" })})
            AND UPPER(REPLACE(flight_number, ' ', '')) = $3
            AND substr(${departs}, 1, 10) = $4
            AND UPPER(COALESCE(departure_airport_code, '')) = $5
            AND UPPER(COALESCE(arrival_airport_code, '')) = $6
            ${airportsKnown ? "" : `AND substr(${departs}, 1, 16) = ${add(clock(before, "departure"))}`}`,
    params
  }];
}
