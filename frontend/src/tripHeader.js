// The heading of the Trips screen: which Trip this is, and what can be done with it.
import { flightKey, keyed } from "./passes.js";
import { isoDay, toFlight } from "./flight.js";
import { getState, getVisibleTrips } from "./state.js";
import { count, countLegs } from "./rows.js";
import { isFor, shownPassenger } from "./tripFilter.js";
import { toTrain } from "./train.js";

const DATES = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function tripDates(trip) {
  const [from, to] = [trip?.start_date, trip?.end_date || trip?.start_date].map((day) => Date.parse(isoDay(day)));
  if (Number.isNaN(from) || Number.isNaN(to)) return "";
  return from <= to ? DATES.formatRange(from, to) : DATES.format(from);
}

function setText(id, text) {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
}
export function showNewTripForm(shown) {
  document.getElementById("trip-form")?.classList.toggle("hidden", !shown);
}

export function renderTripHeader() {
  const { trips, selectedTripId, flights, trains, hotels } = getState();
  const trip = trips.find((row) => row.id === selectedTripId);
  const passenger = shownPassenger();
  const legs = keyed([...flights.map((row) => toFlight(row)), ...trains.map((row) => toTrain(row))])
    .filter((leg) => isFor(passenger, leg.passengers));
  const stays = hotels.filter((hotel) => isFor(passenger, hotel.passenger_names));
  const shown = new Map(legs.map((leg) => [flightKey(leg), leg])); // as many as the list shows
  const parts = [countLegs([...shown.values()]), stays.length && count(stays.length, "hotel")];
  setText("trip-title", trip ? trip.name || "Unnamed trip" : trips.length ? "No upcoming trips" : "No trips yet");
  setText("trip-dates", tripDates(trip));
  setText("trip-events-summary", trip ? parts.filter(Boolean).join(", ") : "");
  showNewTripForm(!trip);
  document.getElementById("cancel-new-trip-btn")?.classList.toggle("hidden", !trip);
  document.getElementById("trip-add")?.classList.toggle("hidden", !trip);
  document.getElementById("trip-select")?.classList.toggle("hidden", !getVisibleTrips().length);
  // Only the Owner can share, rename, merge or delete a Trip.
  for (const id of ["trip-share-btn", "trip-rename-btn", "trip-delete-btn"]) {
    document.getElementById(id)?.classList.toggle("hidden", !trip || !!trip.is_shared);
  }
  const canMerge = trip && !trip.is_shared && trips.some((other) => other.id !== trip.id && !other.is_shared);
  document.getElementById("trip-merge-btn")?.classList.toggle("hidden", !canMerge);
}
