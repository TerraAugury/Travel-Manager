// Where the dates of a new flight, train or hotel start: a phone opens an empty date on the month of today.
import { tripRange } from "./forms.js";
import { isoDay } from "./flight.js";
import { getState } from "./state.js";

const field = (id) => document.getElementById(id);
const dayAfter = (day) => new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);

// The first day of what is in the Trip, or the one the Trip was given.
function firstDay() {
  const { trips, selectedTripId } = getState();
  return tripRange().start || isoDay(trips.find(({ id }) => id === selectedTripId)?.start_date) || "";
}

// kind: the form that just opened to add something.
export function startOnTrip(kind) {
  const day = firstDay();
  if (!day) return;
  field({ flight: "flight-lookup-date", train: "train-date", hotel: "hotel-checkin" }[kind]).value = day;
  if (kind === "hotel") followCheckin();
}

// One night, until someone chooses a check-out. The browser refuses one before the check-in.
export function followCheckin() {
  const [day, checkout] = [field("hotel-checkin").value, field("hotel-checkout")];
  checkout.min = day;
  if (day && (checkout.value === checkout.dataset.ours || !(checkout.value > day))) checkout.value = checkout.dataset.ours = dayAfter(day);
}

// Shows a date and time while the field is being used. Left untouched, it is empty again: nobody chose it.
function offer(form, id, suggest) {
  let offered = "";
  let refused = false;
  const takeBack = () => {
    if (offered && field(id).value === offered) field(id).value = "";
    offered = "";
  };
  field(id).addEventListener("focus", () => {
    if (!field(id).value && !refused) field(id).value = offered = suggest();
  });
  field(id).addEventListener("input", () => { offered = ""; });
  field(id).addEventListener("blur", takeBack);
  // Save, also by Enter, which presses it. The browser then refuses the empty field and moves there:
  // offering a time again would look as if nothing was missing.
  field(form).addEventListener("click", ({ target }) => { if (target.closest?.("[type=submit]")) takeBack(); });
  field(id).addEventListener("invalid", () => {
    refused = true;
    setTimeout(() => { refused = false; });
  });
}

export function bindDateDefaults() {
  const at = (dayField, time) => (field(dayField).value ? `${field(dayField).value}T${time || "12:00"}` : "");
  offer("flight-form", "flight-dep-time", () => at("flight-lookup-date"));
  offer("flight-form", "flight-arr-time", () => field("flight-dep-time").value || at("flight-lookup-date"));
  offer("train-form", "train-arrival", () => at("train-date", field("train-time").value));
  field("hotel-checkin").addEventListener("input", followCheckin);
}
