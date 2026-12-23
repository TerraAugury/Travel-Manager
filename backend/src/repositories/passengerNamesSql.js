// Selects a record's Passenger names with the record itself. A query per record would
// pass the 50 queries per request that D1 allows on the Free plan.
export function passengerNamesSql({ linkTable, linkColumn }, alias) {
  return `(SELECT json_group_array(name) FROM (
    SELECT p.name FROM ${linkTable} link
    JOIN passengers p ON p.id = link.passenger_id
    WHERE link.${linkColumn} = ${alias}.id
    ORDER BY LOWER(p.name)
  )) AS passenger_names`;
}

export function withPassengerNames(rows) {
  return rows.map((row) => ({ ...row, passenger_names: JSON.parse(row.passenger_names || "[]") }));
}
