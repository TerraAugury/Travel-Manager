import { getState, getFlightProvider, getVisibleTrips, isTripLoading, setFlightProvider, setShowPastTrips } from "./state.js";
import { confirmAction, confirmDelete, isConfirmOpen } from "./confirmDialog.js";
import { resetFlightLookupFallback } from "./flightFallbackState.js";
import { startOnTrip } from "./dateDefaults.js";
import { fillFlightForm } from "./forms.js";
import { eventElement } from "./html.js";
import { showLookupQuota } from "./lookupQuota.js";
import { closeOverlay, hasUnsavedInput, openOverlay, topOverlayId } from "./overlay.js";
import { count } from "./rows.js";
import { showNewTripForm } from "./tripHeader.js";

function switchScreen(screen) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active-screen"));
  document.getElementById(`screen-${screen}`)?.classList.add("active-screen");
  document.querySelectorAll(".tab-btn").forEach((tab) => {
    if (tab.dataset.screen === screen) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
}

// Tapping outside or Escape can be an accident: ask before losing what was typed.
async function leaveOverlay() {
  const id = topOverlayId();
  if (!id) return;
  if (hasUnsavedInput(id) && !(await confirmAction({ title: "Discard changes?", message: "What you entered has not been saved.", confirmText: "Discard", cancelText: "Keep editing", overlayId: id }))) return;
  closeOverlay(id);
}

// Menus and rows are <details>: only closing them on Escape or on a tap elsewhere is ours.
function closeDetails(details) {
  details.open = false;
  details.querySelector("summary").focus();
}
function closeMenus(event) {
  const element = eventElement(event);
  for (const menu of document.querySelectorAll("details.menu[open]")) {
    if (!menu.contains(element)) menu.open = false;
    else if (element.closest("button.menu-item")) closeDetails(menu);
  }
}

export function syncFlightProviderSelect() {
  const sel = document.getElementById("flight-provider-select");
  if (sel) sel.value = getFlightProvider();
}

export function bindUI(actions) {
  document.addEventListener("click", (event) => {
    const btn = eventElement(event)?.closest(".tab-btn");
    const screen = btn?.dataset?.screen;
    if (!screen) return;
    event.preventDefault();
    switchScreen(screen);
  });

  document.getElementById("add-flight-btn")?.addEventListener("click", () => {
    document.getElementById("flight-form")?.reset();
    fillFlightForm(null);
    const status = document.getElementById("flight-lookup-status");
    if (status) status.textContent = "";
    startOnTrip("flight");
    setOverlayEditMode("flight", false);
  });
  document.getElementById("add-train-btn")?.addEventListener("click", () => {
    document.getElementById("train-form")?.reset();
    startOnTrip("train");
    setOverlayEditMode("train", false);
  });
  document.getElementById("add-hotel-btn")?.addEventListener("click", () => {
    document.getElementById("hotel-form")?.reset();
    startOnTrip("hotel");
    setOverlayEditMode("hotel", false);
  });

  ["close-flight-overlay", "cancel-flight-btn"].forEach((id) =>
    document.getElementById(id)?.addEventListener("click", () => closeOverlay("flight-overlay"))
  );
  ["close-train-overlay", "cancel-train-btn"].forEach((id) =>
    document.getElementById(id)?.addEventListener("click", () => closeOverlay("train-overlay"))
  );
  ["close-hotel-overlay", "cancel-hotel-btn"].forEach((id) =>
    document.getElementById(id)?.addEventListener("click", () => closeOverlay("hotel-overlay"))
  );
  ["close-trip-overlay", "cancel-trip-btn"].forEach((id) =>
    document.getElementById(id)?.addEventListener("click", () => closeOverlay("trip-overlay"))
  );
  ["close-merge-overlay", "cancel-merge-btn"].forEach((id) =>
    document.getElementById(id)?.addEventListener("click", () => closeOverlay("merge-overlay"))
  );
  document.querySelectorAll(".overlay-backdrop").forEach((bd) =>
    bd.addEventListener("click", leaveOverlay)
  );
  document.addEventListener("keydown", (event) => {
    // The confirm dialog handles its own Escape.
    if (event.key !== "Escape" || event.defaultPrevented || isConfirmOpen()) return;
    if (topOverlayId()) return void leaveOverlay();
    const open = document.activeElement?.closest?.("details[open]") || document.querySelector("details.menu[open]");
    if (open) closeDetails(open);
  });
  // Before the click reaches a menu item, so that a dialog it opens gives the focus back to the menu.
  document.addEventListener("click", closeMenus, true);

  document.getElementById("new-trip-btn")?.addEventListener("click", () => {
    showNewTripForm(true);
    document.getElementById("trip-name")?.focus();
  });
  document.getElementById("cancel-new-trip-btn")?.addEventListener("click", () => showNewTripForm(false));
  document.getElementById("show-past-trips")?.addEventListener("change", async (event) => {
    setShowPastTrips(event.target.checked);
    actions.redrawInsights?.();
    if (typeof actions.onSelectTrip !== "function") return;
    const currentTripId = getState().selectedTripId;
    const visibleTrips = getVisibleTrips(getState().trips);
    const nextTripId = currentTripId && visibleTrips.some((trip) => trip.id === currentTripId)
      ? currentTripId
      : (visibleTrips[0]?.id || null);
    await actions.onSelectTrip(nextTripId);
  });

  document.getElementById("trip-rename-btn")?.addEventListener("click", () => actions.onRenameTrip());
  document.getElementById("trip-merge-btn")?.addEventListener("click", () => actions.onOpenMerge());
  document.getElementById("trip-delete-btn")?.addEventListener("click", async () => {
    const id = getState().selectedTripId;
    if (!id) return;
    const { trips, flights, trains, hotels } = getState();
    const counted = isTripLoading() ? "flights, trains and hotels" : `${count(flights.length, "flight")}${trains.length ? `, ${count(trains.length, "train")}` : ""} and ${count(hotels.length, "hotel")}`;
    const lost = `Its ${counted} are deleted too.`;
    if (!(await confirmDelete("trip", trips.find((row) => row.id === id)?.name, lost))) return;
    await actions.onDeleteTrip(id);
  });

  document.getElementById("settings-btn")?.addEventListener("click", () => {
    syncFlightProviderSelect();
    showLookupQuota();
    openOverlay("settings-overlay");
  });
  document.getElementById("close-settings-overlay")?.addEventListener("click", () => closeOverlay("settings-overlay"));
  document.getElementById("flight-provider-select")?.addEventListener("change", (e) => {
    setFlightProvider(e.target.value);
    showLookupQuota();
  });
}

const openedIn = {};
// The Trip that was selected when the flight, train or hotel form opened: a refresh may select another one.
export const tripOfForm = (type) => openedIn[type];

export function setOverlayEditMode(type, editing) {
  openedIn[type] = getState().selectedTripId;
  const titleEl = document.getElementById(`${type}-overlay-title`);
  if (titleEl) titleEl.textContent = editing ? `Edit ${type}` : `Add ${type}`;
  if (type === "flight") resetFlightLookupFallback();
  openOverlay(`${type}-overlay`);
}
