// The year, Passenger and route choices above the map. Each one lists only what the others leave.
import { esc } from "../html.js";
import { byUse } from "../people.js";
import { dedupeFlightsForMap, getPassengerFlights, normalizePassengerNames } from "./flightUtils.js";
import { routeOf } from "./mapPlaces.js";
import { renderYears } from "./yearButtons.js";

function fillSelect(select, values, selected, label = (value) => value) {
  select.innerHTML = `<option value="__all__">All</option>${values.map((value) => `<option value="${esc(value)}">${esc(label(value))}</option>`).join("")}`;
  select.value = selected || "__all__";
}

export function renderMapControls({ trips, mapState, els, cityIndex }) {
  const rows = dedupeFlightsForMap(getPassengerFlights(trips, null))
    .map((flight) => ({ flight, routeKey: routeOf(flight, cityIndex)?.routeKey }))
    .filter((row) => row.routeKey);
  const flownBySelected = (row) => !mapState.passenger || row.flight.paxNames.includes(mapState.passenger);
  const onSelectedRoute = (row) => !mapState.routeKey || row.routeKey === mapState.routeKey;

  const years = [...new Set(rows.filter((row) => flownBySelected(row) && onSelectedRoute(row)).map((row) => row.flight.year))];
  const currentYear = new Date().getFullYear();
  if (!years.includes(mapState.year)) mapState.year = !years.length || years.includes(currentYear) ? currentYear : Math.max(...years);
  renderYears(els["map-year-list"], years, mapState.year);

  const inYear = rows.filter((row) => row.flight.year === mapState.year);
  const flightsPerRoute = new Map();
  for (const { routeKey } of inYear.filter(flownBySelected)) flightsPerRoute.set(routeKey, (flightsPerRoute.get(routeKey) || 0) + 1);
  const routes = [...flightsPerRoute.keys()].sort((a, b) => flightsPerRoute.get(b) - flightsPerRoute.get(a));
  if (!routes.includes(mapState.routeKey)) mapState.routeKey = null;
  fillSelect(els["map-route"], routes, mapState.routeKey, (key) => key.replace("__", " ↔ "));

  const passengers = normalizePassengerNames(inYear.filter(onSelectedRoute).flatMap((row) => row.flight.paxNames)).sort(byUse);
  if (!passengers.includes(mapState.passenger) && !mapState.nextFlightOnly) mapState.passenger = null;
  fillSelect(els["map-passenger"], passengers, mapState.passenger);
}
