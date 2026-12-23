// The train form. Its data-mode says what it shows: "search" (stations, date and results), "picked" (the trains of
// the journey that was chosen), "manual" (one train by hand) or "edit" (the same, for a saved train).
import { esc, setFields } from "./html.js";
import { readPassengers, showPassengers } from "./passengerPicker.js";
import { dayLabel } from "./rows.js";
import { createStationField } from "./stationField.js";
import { countryOptions } from "./trainDialog.js";
import { toTrain } from "./train.js";

const el = (id) => document.getElementById(id);
const valueOf = (id) => String(el(id)?.value || "").trim();

let lookups = { findStations: async () => [] };
let edited = null; // the saved train the form shows
let picked = null; // the trains of the chosen journey
let shownDay = ""; // the last whole date in the form
let ownArrival = false; // the User set the arrival: it stays

export const modeOf = () => el("train-form").dataset.mode;
export function showMode(mode) {
  el("train-form").dataset.mode = mode;
}
export function say(message) {
  const status = el("train-status");
  status.textContent = message;
  if (message) status.scrollIntoView?.({ block: "nearest" }); // Save is pinned, the message is not
}

// What went wrong with a search, and the way on: by hand, with the stations and the date that are there.
export function goManual(reason) {
  showMode("manual");
  say(`⚠ ${reason}${/by hand/.test(reason) ? "" : " Enter the train by hand."}`);
}

const field = (id) => createStationField(id, {
  find: (text) => lookups.findStations(text),
  onUnavailable: (error) => { if (modeOf() === "search") goManual(error.message); } // someone typing by hand needs no search
});
export const stations = { from: field("from"), to: field("to") };

export function bindTrainForm(functions) {
  lookups = functions;
  for (const station of Object.values(stations)) station.bind();
  el("train-form").addEventListener("reset", () => fillTrainForm(null));
  el("train-date").addEventListener("input", moveArrival);
  el("train-arrival").addEventListener("input", () => { ownArrival = true; });
}

// The arrival has its own date: it moves along when the train moves to another day.
function moveArrival() {
  const [day, arrival] = [valueOf("train-date"), valueOf("train-arrival")];
  if (!day) return; // while it is being typed
  if (shownDay && arrival && !ownArrival) {
    const moved = Date.parse(`${arrival.slice(0, 16)}Z`) + Date.parse(day) - Date.parse(shownDay);
    if (!Number.isNaN(moved)) el("train-arrival").value = new Date(moved).toISOString().slice(0, 16);
  }
  shownDay = day;
}

const stationOf = (train, side) => ({
  name: train[`${side}Name`], country: train[`${side}Country`], latitude: train[`${side}Latitude`], longitude: train[`${side}Longitude`], timezone: train[`${side}Timezone`]
});

export function fillTrainForm(row) {
  if (!el("train-form")) return;
  edited = row ? { ...toTrain(row), departureTimezone: row.departure_timezone, arrivalTimezone: row.arrival_timezone } : null;
  picked = null;
  shownDay = edited?.day || "";
  ownArrival = false;
  stations.from.set(edited && stationOf(edited, "departure"));
  stations.to.set(edited && stationOf(edited, "arrival"));
  setFields({
    "train-date": edited?.day || "",
    "train-after": "08:00",
    "train-time": edited?.departureTime || "",
    "train-arrival": edited?.arrivalLocal || "",
    "train-number": edited?.flightNumber || "",
    "train-operator": edited?.airline || "",
    "train-booking": edited?.pnr || ""
  });
  for (const id of ["train-results", "train-picked"]) el(id).innerHTML = "";
  showPassengers("train", edited?.passengers || []);
  showMode(edited ? "edit" : "search");
  say("");
}

const SIDES = ["departure", "arrival"];

// The trains of the chosen journey. A station whose country is not known gets a field for it.
export function showPicked(trains) {
  picked = trains;
  el("train-picked").innerHTML = trains.map((train, i) => `<article class="leg"><h4>${esc(train.trainNumber)}, ${esc(dayLabel(train.departureScheduledLocal.slice(0, 10)))} <span>${esc(train.operator)}</span></h4>${SIDES.map((side) => {
    const [name, country, time] = ["StationName", "Country", "ScheduledLocal"].map((key) => train[`${side}${key}`]);
    const id = `train-picked-country-${i}-${side}`;
    return `<p class="leg-stop"><span class="flight-time">${esc(time.slice(11))}</span><i></i><span>${esc(name)}</span></p>${country ? "" : `<div class="field"><label for="${id}">Country of ${esc(name)}</label><select id="${id}">${countryOptions()}</select></div>`}`;
  }).join("")}</article>`).join("");
  showMode("picked");
  say("");
}

function readPicked() {
  const trains = picked.map((train, i) => ({ ...train, ...Object.fromEntries(SIDES.map((side) => [`${side}Country`, train[`${side}Country`] || valueOf(`train-picked-country-${i}-${side}`) || null])) }));
  const unknown = trains.flatMap((train) => SIDES.filter((side) => !train[`${side}Country`]).map((side) => `country of the station ${train[`${side}StationName`]}`));
  return { trains, missing: [...new Set(unknown)] };
}

const stationFields = (side, station) => ({
  [`${side}StationName`]: station.name, [`${side}Country`]: station.country, [`${side}Latitude`]: station.latitude, [`${side}Longitude`]: station.longitude, [`${side}Timezone`]: station.timezone
});

function readManual() {
  const [from, to] = [stations.from.read(), stations.to.read()];
  const [date, time] = [valueOf("train-date"), valueOf("train-time")];
  const missing = [
    !from.name && "From", !to.name && "To", !date && "Date", !time && "Departure", !valueOf("train-number") && "Train number",
    ...[from, to].map((station) => station.name && !station.country && `country of the station ${station.name}`)
  ].filter(Boolean);
  const train = {
    trainNumber: valueOf("train-number"), operator: valueOf("train-operator") || null,
    ...stationFields("departure", from), departureScheduledLocal: `${date}T${time}`,
    ...stationFields("arrival", to), arrivalScheduledLocal: valueOf("train-arrival").slice(0, 16) || null
  };
  // Another number, station or departure is another train: its live status is looked up anew.
  const same = edited && edited.flightNumber === train.trainNumber && edited.departureLocal === train.departureScheduledLocal
    && edited.departureName === from.name && edited.arrivalName === to.name;
  return { trains: [{ ...train, providerTripIds: same ? edited.providerTripIds : null }], missing };
}

// The trains to save, or null when something is missing; the form then says what.
export function readTrainBodies() {
  if (modeOf() === "search") {
    say("⚠ Choose a train from the list, or enter it by hand.");
    return null;
  }
  const { trains, missing } = modeOf() === "picked" ? readPicked() : readManual();
  if (missing.length) {
    say(`⚠ Still needed: ${missing.join(", ")}.`);
    return null;
  }
  const shared = { bookingReference: valueOf("train-booking") || null, passengerNames: readPassengers("train") };
  return trains.map((train) => ({ ...train, ...shared }));
}
