// The Passengers of the flight, train and hotel forms: a name to tap for each known one, and a field to add someone.
import { esc } from "./html.js";
import { byUse, peopleNames, personColour } from "./people.js";
import { getState } from "./state.js";

const FORMS = ["flight", "train", "hotel"];
const part = (form, name) => document.getElementById(`${form}-passenger-${name}`);
const boxes = (form) => [...(part(form, "list")?.querySelectorAll("input") || [])];
const chosen = (form) => boxes(form).filter((box) => box.checked).map((box) => box.value);

function choice(name, on) {
  return `<label class="choice" style="--person:${personColour(name)}"><input type="checkbox" value="${esc(name)}"${on ? " checked" : ""}/>${esc(name)}</label>`;
}

// The Passengers of all the User's Trips, the most used first. `on` decides how a name is spelled.
function namesToShow(on) {
  const onTrip = getState().passengers.map((passenger) => String(passenger?.name || "").trim());
  const names = new Map();
  for (const name of [...onTrip, ...peopleNames()].filter(Boolean)) if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  for (const name of on) names.set(name.toLowerCase(), name);
  return [...names.values()].sort(byUse);
}

function draw(form, on) {
  const list = part(form, "list");
  if (list) list.innerHTML = namesToShow(on).map((name) => choice(name, on.includes(name))).join("");
}

export function showPassengers(form, names) {
  draw(form, names);
  if (part(form, "new")) part(form, "new").value = "";
}

function addTyped(form) {
  const field = part(form, "new");
  const typed = (field?.value || "").split(",").map((name) => name.trim().replace(/\s+/g, " ")).filter(Boolean);
  let on = chosen(form);
  for (const name of typed) {
    const same = (other) => other.toLowerCase() === name.toLowerCase();
    // The server keeps the latest spelling: capitals were typed on purpose, all lower case was haste.
    const known = name === name.toLowerCase() && [...on, ...boxes(form).map((box) => box.value)].find(same);
    on = [...on.filter((other) => !same(other)), known || name];
  }
  if (typed.length) draw(form, on);
  if (field) field.value = "";
}

// A name typed but not added counts too.
export function readPassengers(form) {
  addTyped(form);
  return chosen(form);
}

// Draws only what changed: a form may be open, with the focus on one of the names.
export function syncPassengerPickers() {
  for (const form of FORMS) {
    const names = namesToShow(chosen(form));
    // Not for another order: the name under a finger would change.
    if (names.sort().join() !== boxes(form).map((box) => box.value).sort().join()) draw(form, chosen(form));
  }
}

export function bindPassengerPickers() {
  for (const form of FORMS) {
    document.getElementById(`${form}-form`)?.addEventListener("reset", () => showPassengers(form, []));
    part(form, "add-btn")?.addEventListener("click", () => {
      addTyped(form);
      part(form, "new").focus();
    });
    part(form, "new")?.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault(); // Enter would save the form
      if (!event.isComposing) addTyped(form);
    });
  }
}
