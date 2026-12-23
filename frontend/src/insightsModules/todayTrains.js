// Live status of trains on the Today screen. The server keeps the last one with the train, so it also comes
// with the export: then it is there without a connection, and from the refresh of another User.
import { esc } from "../html.js";
import { timeNow } from "./todayFlightCard.js";

const FAILED = "Could not get the live status. Try again.";
const latest = new Map(); // train id -> { live, liveAt, ride } of a refresh
const failures = new Set();
const refreshing = new Set();

export function forgetTrainLive() {
  for (const known of [latest, failures, refreshing]) known.clear();
}

// Changed by a correction: what was known is then about the train before it.
const rideOf = (train) => [train.flightNumber, train.departureName, train.departureLocal, train.arrivalName, train.arrivalLocal].join("|");
const refreshed = (booking) => [latest.get(booking.id)].filter((known) => known?.ride === rideOf(booking));
const bookingsOf = (train) => train.bookings || [train];

// The newest status of a train, whoever's booking it was asked for.
function knownOf(train) {
  return bookingsOf(train).flatMap((booking) => [booking, ...refreshed(booking)]).filter((known) => known.live)
    .sort((a, b) => b.liveAt - a.liveAt)[0] || null;
}

export function trainTime(train, side) {
  const live = knownOf(train)?.live;
  return live && !live.cancelled ? timeNow(live[`${side}Local`], train[`${side}Local`]) : "";
}

const minutesLate = (live, train, side) => (Date.parse(`${live[`${side}Local`]}Z`) - Date.parse(`${train[`${side}Local`]}Z`)) / 60000;

function statusOf(train, live) {
  if (!live) return ["", ""];
  if (live.cancelled) return ["Cancelled", "cancelled"];
  if (!live.known) return ["No live status for this train", ""];
  // When it arrives says more than when it left.
  const late = ["arrival", "departure"].map((side) => minutesLate(live, train, side)).find((minutes) => !Number.isNaN(minutes)) || 0;
  return late > 0 ? [`Delayed by ${late} min`, "late"] : ["On time", "on-time"];
}

const noteOf = (train, known) => (bookingsOf(train).some(({ id }) => failures.has(id)) ? FAILED
  : known ? `Updated ${new Date(known.liveAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "");

// between: for a train of a Connection, its times at the stations that the closed pass leaves out.
export function trainStatus(train, { between = "" } = {}) {
  const known = knownOf(train);
  const [status, look] = statusOf(train, known?.live);
  const number = esc(train.flightNumber);
  const head = [between && `<strong>${number}</strong>`, status && `<span class="live-status ${look}">${status}</span>`, between].filter(Boolean).join(" ");
  const platforms = ["departure", "arrival"].filter((side) => known?.live[`${side}Platform`])
    .map((side) => `<li>${esc(train[`${side}Name`])} platform <strong>${esc(known.live[`${side}Platform`])}</strong></li>`).join("");
  const asks = bookingsOf(train).find((booking) => booking.departureLatitude !== null && booking.arrivalLatitude !== null); // the others cannot be found
  const busy = asks && refreshing.has(asks.id);
  const button = asks ? `<button type="button" class="btn btn-ghost btn-xs" id="refresh-train-${esc(asks.id)}" data-refresh-train="${esc(asks.id)}" data-trip-id="${esc(asks.tripId)}"${busy ? ' aria-disabled="true"' : ""}>${busy ? "Refreshing…" : "Refresh status"}<span class="visually-hidden"> of ${number}</span></button> ` : "";
  return `<div class="live">${head ? `<p>${head}</p>` : ""}${platforms ? `<ul>${platforms}</ul>` : ""}${asks ? `<p>${button}<span class="hint">${noteOf(train, known)}</span></p>` : ""}</div>`;
}

// refresh(tripId, id) asks the server. isCurrent() is false once another User signed in.
export async function refreshTrainLive(train, { refresh, redraw, say, isCurrent }) {
  const { id, tripId } = train;
  if (refreshing.has(id)) return;
  failures.delete(id);
  refreshing.add(id);
  redraw();
  try {
    const answer = await refresh(tripId, id);
    if (isCurrent()) latest.set(id, { ...answer, ride: rideOf(train) });
  } catch {
    if (isCurrent()) failures.add(id);
  } finally {
    refreshing.delete(id);
  }
  if (!isCurrent()) return;
  redraw();
  const known = knownOf(train);
  say([train.flightNumber, failures.has(id) ? "" : statusOf(train, known?.live)[0], noteOf(train, known)].filter(Boolean).join(". "));
}
