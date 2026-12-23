import { getShowPastTrips, getState, getVisibleTrips, isTripLoading } from "./state.js";
import { renderAdminUsers } from "./adminUsers.js";
import { ADD_BUTTONS } from "./offlineUi.js";
import { syncPassengerPickers } from "./passengerPicker.js";
import { renderTripEvents } from "./tripEventTiles.js";
import { renderTripFilter, shownPassenger } from "./tripFilter.js";
import { renderTripSide } from "./tripSide.js";
import { renderTripHeader } from "./tripHeader.js";
import { refreshTripShareSummary } from "./tripShareSummary.js";

function syncAdminMenu(user) {
  const isAdmin = user?.role === "admin";
  document.querySelectorAll(".admin-only-menu").forEach((el) => {
    el.classList.toggle("hidden", !isAdmin);
  });
  document.getElementById("topbar-admin-badge")?.classList.toggle("hidden", !isAdmin);
}

function formatTripMonthYear(startDate) {
  const raw = String(startDate || "").trim();
  if (!raw) return "";
  const isoDate = /^(\d{4})-(\d{2})-\d{2}$/.exec(raw);
  if (isoDate) return `${isoDate[2]}/${isoDate[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "";
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = String(d.getFullYear());
  return `${month}/${year}`;
}

export function buildTripSelectLabel(trip) {
  const name = String(trip?.name || "").trim() || "Unnamed trip";
  const monthYear = formatTripMonthYear(trip?.start_date);
  return monthYear ? `${name} (${monthYear})` : name;
}

function renderTripSelect(trips, selectedTripId) {
  const select = document.getElementById("trip-select");
  if (!select) return;
  select.innerHTML = "";
  trips.forEach((trip) => {
    const opt = document.createElement("option");
    opt.value = trip.id;
    opt.textContent = buildTripSelectLabel(trip);
    if (trip.id === selectedTripId) opt.selected = true;
    select.appendChild(opt);
  });
}

// The heading, the Passengers to choose from, the days and the panel beside them: all that changes with the chosen Passenger.
function renderSelectedTrip(actions) {
  renderTripHeader();
  renderTripFilter(() => renderSelectedTrip(actions));
  if (getState().selectedTripId && !isTripLoading()) {
    const trip = { ...getState(), passenger: shownPassenger() };
    renderTripEvents(trip, actions);
    return renderTripSide(trip);
  }
  renderTripSide(null);
  const list = document.getElementById("trip-events-list");
  if (list) list.innerHTML = getState().selectedTripId ? '<div class="tiles-empty">Loading…</div>' : "";
}

export function render(actions = {}) {
  const state    = getState();
  const bootPanel = document.getElementById("boot-panel");
  const authPanel = document.getElementById("auth-panel");
  const appPanel  = document.getElementById("app-panel");
  const userLine  = document.getElementById("user-line");

  if (state.isBootstrapping) {
    bootPanel?.classList.remove("hidden");
    authPanel.classList.add("hidden");
    appPanel.classList.add("hidden");
    userLine.textContent = "";
    syncAdminMenu(null);
    return;
  }

  bootPanel?.classList.add("hidden");
  if (state.user) {
    authPanel.classList.add("hidden");
    appPanel.classList.remove("hidden");
    userLine.textContent = state.user.email || "";
  } else {
    authPanel.classList.remove("hidden");
    appPanel.classList.add("hidden");
    userLine.textContent = "";
  }
  syncAdminMenu(state.user);

  const showPastTripsToggle = document.getElementById("show-past-trips");
  if (showPastTripsToggle) showPastTripsToggle.checked = getShowPastTrips();
  renderTripSelect(getVisibleTrips(state.trips), state.selectedTripId);
  syncPassengerPickers();
  const trip = state.trips.find((row) => row.id === state.selectedTripId);
  void refreshTripShareSummary(state.token, trip?.is_shared ? null : state.selectedTripId); // the Owner's own Shares

  const hasTrip  = !!state.selectedTripId;
  for (const id of ADD_BUTTONS) {
    const button = document.getElementById(id);
    if (button) button.disabled = !hasTrip;
  }

  renderSelectedTrip(actions);

  renderAdminUsers();
}
