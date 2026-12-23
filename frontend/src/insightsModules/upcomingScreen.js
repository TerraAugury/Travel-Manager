import { confirmDelete } from "../confirmDialog.js";
import { getShowPastTrips } from "../state.js";
import { todayDay } from "../flight.js";
import { legsFromTrips } from "../legs.js";
import { boardingPass, flightSummary } from "../flightCards.js";
import { esc, eventElement } from "../html.js";
import { boardingPasses } from "../passes.js";
import { byUse } from "../people.js";
import { copyClicked, daySection, drawRows } from "../rows.js";

function renderDays(passes, trips) {
  const tripNames = new Map(trips.map((trip) => [String(trip.id), trip.name]));
  const byDay = new Map();
  for (const pass of passes) {
    const day = pass.legs[0].listDay;
    byDay.set(day, (byDay.get(day) || "") + boardingPass(pass, { tripNames }));
  }
  return [...byDay.keys()].sort().map((day) => daySection(day, byDay.get(day))).join("");
}

export function renderUpcomingScreen({ trips, upcomingState, els, actions = {} }) {
  const listEl = els["upcoming-list"];
  const emptyEl = els["upcoming-empty"];
  const passSelect = els["upcoming-passenger"];
  if (!listEl || !emptyEl) return;
  const passengers = [...new Set(legsFromTrips(trips).flatMap((flight) => flight.passengers))].sort(byUse);
  if (passSelect) {
    passSelect.innerHTML = '<option value="">All passengers</option>';
    for (const passenger of passengers) passSelect.insertAdjacentHTML("beforeend", `<option value="${esc(passenger)}"${passenger === upcomingState.passenger ? " selected" : ""}>${esc(passenger)}</option>`);
    if (upcomingState.passenger && !passengers.includes(upcomingState.passenger)) { upcomingState.passenger = ""; passSelect.value = ""; }
  }
  upcomingState.passenger = passSelect ? (passSelect.value || "") : upcomingState.passenger;
  const today = todayDay();
  const includePast = getShowPastTrips();
  const legs = legsFromTrips(trips);
  // A pass is shown whole until its last flight or train, and for every Passenger on it.
  const passes = boardingPasses(legs).filter(({ passengers: names, legs: shown }) => (includePast || shown[shown.length - 1].listDay >= today)
    && (!upcomingState.passenger || names.includes(upcomingState.passenger)));
  emptyEl.classList[passes.length ? "add" : "remove"]("hidden");
  drawRows(listEl, renderDays(passes, trips));
  listEl.onclick = async (event) => {
    const element = eventElement(event);
    if (copyClicked(element)) return;
    for (const [noun, edit, remove] of [["flight", actions.onEditFlight, actions.onDeleteFlight], ["train", actions.onEditTrain, actions.onDeleteTrain]]) {
      const editButton = element?.closest(`[data-edit-${noun}]`);
      if (editButton) return void edit?.(editButton.getAttribute("data-trip-id"), editButton.getAttribute(`data-edit-${noun}`));
      const deleteButton = element?.closest(`[data-del-${noun}]`);
      if (!deleteButton) continue;
      const id = deleteButton.getAttribute(`data-del-${noun}`);
      const leg = legs.find((row) => row.id === id);
      const tripName = trips.find((trip) => String(trip.id) === leg.tripId)?.name;
      if (await confirmDelete(noun, leg.flightNumber, flightSummary(leg, tripName))) await remove?.(deleteButton.getAttribute("data-trip-id"), id);
      return;
    }
  };
}
