// The Trips screen for one Passenger: the names to tap, and what is theirs.
import { esc, eventElement } from "./html.js";
import { byUse, personColour } from "./people.js";
import { getState, isTripLoading, setTripPassenger } from "./state.js";

export const isFor = (passenger, names) => !passenger || (names || []).includes(passenger);

// The Passengers of the selected Trip. One alone, or none, leaves nothing to choose.
function namesToChoose() {
  const { flights, trains, hotels } = getState();
  const names = [...new Set([...flights, ...trains, ...hotels].flatMap((row) => row.passenger_names || []))];
  return names.length > 1 ? names.sort(byUse) : [];
}

// Whom the screen shows, "" for everyone. The choice stays for the next Trip, if that one offers it too.
export function shownPassenger() {
  const { tripPassenger } = getState();
  return namesToChoose().includes(tripPassenger) ? tripPassenger : "";
}

function pill(name, shown) {
  const colour = name ? ` style="--person:${personColour(name)}"` : "";
  return `<button type="button" class="chip-button"${colour} data-passenger="${esc(name)}" aria-pressed="${name === shown}">${esc(name) || "Everyone"}</button>`;
}

export function renderTripFilter(redraw) {
  const row = document.getElementById("trip-passengers");
  if (!row) return;
  const names = namesToChoose();
  const shown = shownPassenger();
  // Forgotten where it is of no use, or it would hide things as soon as someone else joins this Trip.
  if (!shown && !isTripLoading()) setTripPassenger("");
  const focused = row.contains(document.activeElement) && document.activeElement.dataset.passenger;
  row.innerHTML = names.length ? ["", ...names].map((name) => pill(name, shown)).join("") : "";
  if (focused !== false) [...row.querySelectorAll("button")].find((button) => button.dataset.passenger === focused)?.focus({ preventScroll: true });
  row.onclick = (event) => {
    const button = eventElement(event)?.closest("[data-passenger]");
    if (!button) return;
    setTripPassenger(button.dataset.passenger);
    redraw();
  };
}
