// The boarding pass of flights or trains on Trips, Upcoming and Today: the whole route of the people on it, from the first
// departure to the last arrival. It opens on a tap and then shows each flight and Layover.
import { describeConnection } from "./connection.js";
import { esc } from "./html.js";
import { wordsFor } from "./passWords.js";
import { passengerChip } from "./people.js";
import { copyButton, count, dayLabel, MORE } from "./rows.js";

const NO_TIME = "--:--";
const list = (values) => [...new Set(values.filter(Boolean))].join(", ");

const chips = (names) => `<span class="chips">${names.map(passengerChip).join(" ") || '<span class="hint">No passengers</span>'}</span>`;

// "+1" next to an arrival on the day after the first departure.
function dayShift(flight, first = flight) {
  const days = Math.round((Date.parse(flight.arrivalDay) - Date.parse(first.day)) / 86400000);
  if (!days) return ""; // also without a day on one side
  const words = { 1: "next day", "-1": "day before" }[days] || (days > 0 ? `${days} days later` : `${-days} days before`);
  return `<span class="day-shift" aria-hidden="true">${days > 0 ? "+" : ""}${days}</span><span class="visually-hidden"> ${words}</span>`;
}

function passEnd(flight, side, live, shift = "") {
  const [code, name, time] = ["Code", "Name", "Time"].map((field) => flight[`${side}${field}`]);
  if (flight.kind === "train") return `<span class="pass-end"><span class="pass-station">${esc(name)}</span> <span><span class="flight-time">${esc(time || NO_TIME)}</span>${shift}</span>${live?.(flight, side) || ""}</span>`;
  return `<span class="pass-end"><span class="flight-code">${esc(code || "?")}</span> <span><span class="flight-time">${esc(time || NO_TIME)}</span>${shift}</span>${live?.(flight, side) || ""} <span class="pass-airport">${esc(name === code ? "" : name)}</span></span>`;
}

// Where someone saved this flight with other times than the pass shows.
function otherTimes(leg, several) {
  return [...leg.bookings, ...leg.otherBookings].map((flight) => {
    if (!["departureLocal", "arrivalLocal"].some((time) => flight[time] && flight[time] !== leg[time])) return "";
    const who = list(flight.passengers) || (flight.pnr && `${wordsFor(flight).booking} ${flight.pnr}`) || "another booking";
    return `<span class="pass-note">${several ? `${esc(leg.flightNumber)} saved` : "Saved"} for ${esc(who)}: ${esc(flight.departureTime || NO_TIME)} to ${esc(flight.arrivalTime || NO_TIME)}${dayShift(flight)}</span>`;
  }).join("");
}

function bookingButtons(flight, label) {
  const ids = `="${esc(flight.id)}"${flight.tripId ? ` data-trip-id="${esc(flight.tripId)}"` : ""}`;
  const { noun } = wordsFor(flight);
  const which = `<span class="visually-hidden"> ${esc(list([flight.flightNumber, ...flight.passengers]))}</span>`;
  return `<div class="row-actions">${label}<button type="button" class="btn btn-ghost btn-xs" data-edit-${noun}${ids}>Edit ${noun}${which}</button><button type="button" class="btn btn-ghost btn-xs row-delete" data-del-${noun}${ids}>Delete ${noun}${which}</button></div>`;
}

function legStop(flight, side) {
  const [name, code] = [flight[`${side}Name`], flight[`${side}Code`]];
  const airport = name && code && name !== code ? `${name} (${code})` : name || code || wordsFor(flight).unknownPlace;
  return `<p class="leg-stop"><span class="flight-time">${esc(flight[`${side}Time`] || NO_TIME)}</span><i></i><span>${esc(airport)}${side === "arrival" ? dayShift(flight) : ""}</span></p>`;
}

// One flight of the opened pass. With a single flight, the pass above already shows its route.
function legDetails(leg, { legs }) {
  const { noun, Noun } = wordsFor(leg);
  const route = legs.length > 1 ? `<h4>${esc(leg.flightNumber || Noun)}${leg.day === legs[0].day ? "" : `, ${esc(dayLabel(leg.day))}`} <span>${esc(leg.airline)}</span></h4>${legStop(leg, "departure")}${legStop(leg, "arrival")}` : "";
  const others = leg.others.length ? `<p class="hint">Also on this ${noun}: ${esc(list(leg.others))}</p>` : "";
  return route || others ? `<article class="leg">${route}${others}</article>` : "";
}

// Below the route: what was booked together, with its PNR and the buttons for each of its flights.
// Whose it is, in which Trip and for which flight only where there are several.
function bookings({ legs }, { editable = true, tripNames }) {
  const groups = new Map();
  for (const flight of legs.flatMap((leg) => leg.bookings)) {
    const key = [flight.pnr, flight.tripId, ...flight.passengers].join("|");
    groups.set(key, [...(groups.get(key) || []), flight]);
  }
  const severalTrips = new Set([...groups.values()].map(([{ tripId }]) => tripId)).size > 1;
  return [...groups.values()].map((flights) => {
    const [{ pnr, passengers, tripId }] = flights;
    const { Noun, booking, noBooking } = wordsFor(flights[0]);
    const label = (flight) => (legs.length > 1 ? `<strong class="which">${esc(flight.flightNumber || Noun)}</strong>` : "");
    return `<div class="booking">${groups.size > 1 ? chips(passengers) : ""}${severalTrips ? `<p>${esc(tripNames?.get(tripId))}</p>` : ""}
${pnr ? copyButton(pnr, "Copy", `${booking} <strong>${esc(pnr)}</strong> `) : `<p class="hint">${noBooking}</p>`}${editable ? flights.map((flight) => bookingButtons(flight, label(flight))).join("") : ""}</div>`;
  }).join("");
}

// tripNames (id -> name): given when the list mixes Trips. live(flight, side): what is known now about
// a time, as HTML. Such a pass is not dimmed when its schedule is over, as the flight may be late.
// below(leg): HTML that stays visible under the closed pass.
export function boardingPass(pass, options = {}) {
  const { legs, passengers } = pass;
  const { tripNames, live = null, below = null } = options;
  const [first, last] = [legs[0], legs[legs.length - 1]];
  const past = !live && (last.arrivalInstant ?? last.departureInstant ?? Infinity) < Date.now();
  const words = wordsFor(first);
  const { duration, layovers } = describeConnection(legs);
  // Without both timezones, the clocks of two airports do not give the time in between.
  const total = first.departureExact && last.arrivalExact ? duration : "";
  const stops = layovers.length ? `<strong>${count(layovers.length, words.stop)}</strong> <span>${esc(layovers.map(({ code }) => code).join(", "))}</span> ` : "";
  const trips = list(legs.flatMap((leg) => leg.bookings).map(({ tripId }) => tripNames?.get(tripId)));
  const details = legs.map((leg, i) => (i ? `<p class="layover">${layovers[i - 1].duration ? `Layover ${esc(layovers[i - 1].duration)}` : "Change"} in ${esc(layovers[i - 1].code)}</p>` : "") + legDetails(leg, pass)).join("");
  return `<div class="pass${past ? " past" : ""}"><details class="row" data-row="${words.noun} ${esc(pass.id)}"><summary>
<span class="pass-head"><strong>${esc(list(legs.map((leg) => leg.flightNumber)) || words.noNumber)}</strong> <span>${esc(list(legs.map((leg) => leg.airline)))}</span>${past ? '<span class="visually-hidden"> Past</span>' : ""}</span>
<span class="pass-route">${passEnd(first, "departure", live)} <span class="pass-line"><span class="${words.icon}"><i></i></span>${stops}${total ? `<span>${esc(total)}</span>` : ""}</span> ${passEnd(last, "arrival", live, dayShift(last, first))}</span>${legs.map((leg) => otherTimes(leg, legs.length > 1)).join("")}
<span class="pass-stub">${chips(passengers)}${trips ? ` <span class="row-trip">${esc(trips)}</span>` : ""}${MORE}</span></summary>
<div class="row-details">${details}${bookings(pass, options)}</div></details>${below ? legs.map((leg) => below(leg)).join("") : ""}</div>`;
}

// What a flight or train is, for the question before it is deleted.
export function flightSummary(flight, tripName = "") {
  const route = ["departure", "arrival"].map((side) => flight[`${side}Code`] || (flight.kind === "train" && flight[`${side}Name`]) || "?").join(" to ");
  return `${[route, flight.day && dayLabel(flight.day), flight.passengers.length && `for ${flight.passengers.join(", ")}`, tripName && `in the trip ${tripName}`].filter(Boolean).join(", ")}.`;
}
