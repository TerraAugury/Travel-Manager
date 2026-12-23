// Live status on the Today screen: under the times of a boarding pass, and below them.
import { esc } from "../html.js";

// What a time says on the clock of its airport, as "2026-03-08T09:11".
function wallClock(value, timeZone) {
  const text = String(value || "").trim().replace(" ", "T");
  if (timeZone && /(?:Z|[+-]\d{2}:\d{2})$/i.test(text)) {
    try {
      return new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "short" }).format(new Date(text)).replace(" ", "T");
    } catch { /* not a date or not a timezone: the text is the best there is */ }
  }
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.exec(text)?.[0] || "";
}

const zoneOf = (lookup, side) => lookup?.[`${side}_timezone`] || lookup?.[`${side}Timezone`] || "";
const movement = (lookup, kind, side) => wallClock(lookup?.[`${kind}${side === "departure" ? "Departure" : "Arrival"}Time`], zoneOf(lookup, side));

// The revised or predicted time of one end of a flight, or "" while it is as scheduled.
export function liveTime(flight, side, lookup) {
  return timeNow(movement(lookup, "revised", side) || movement(lookup, "predicted", side), flight[`${side}Local`]);
}

// Both on the clock of the airport or station.
export function timeNow(now, scheduled) {
  if (!now || now === scheduled) return "";
  const word = !scheduled ? "" : now > scheduled ? "late" : "early";
  return `<span class="live-time ${word}"><span class="visually-hidden"> now </span>${esc(now.slice(11))} ${word}</span>`;
}

export function normalizeStatus(lookup) {
  const text = String(lookup?.status || "").trim();
  if (!text) return "Status unavailable";
  const lower = text.toLowerCase();
  if (lower.includes("cancel")) return "Cancelled";
  if (lower.includes("land")) return "Landed";
  if (lower.includes("depart") || lower.includes("enroute") || lower.includes("en route")) return "Departed";
  if (lower.includes("on time") || lower === "scheduled") return "On time";
  if (!lower.includes("delay")) return text;
  const raw = String(text.match(/(\d+)\s*(m|min|minute)/i)?.[1] || "").trim();
  const delay = Number(raw || lookup?.delay_minutes || lookup?.delayMinutes || 0);
  return Number.isFinite(delay) && delay > 0 ? `Delayed by ${delay} min` : "Delayed";
}

function statusClass(text) {
  const lower = text.toLowerCase();
  if (lower.startsWith("on time") || lower.startsWith("depart")) return "on-time";
  if (lower.startsWith("delayed")) return "late";
  if (lower.startsWith("cancel")) return "cancelled";
  return "";
}

// Only what is known. "-" stands for an unknown gate in some answers.
function facts(lookup) {
  return [
    ["Terminal", lookup?.terminal],
    ["Check-in desk", lookup?.checkInDesk],
    ["Gate", lookup?.departureGate || lookup?.departure_gate || lookup?.gate],
    ["Took off", movement(lookup, "runway", "departure").slice(11)],
    ["Landed", movement(lookup, "runway", "arrival").slice(11)],
    ["Baggage belt", lookup?.baggageBelt]
  ].map(([label, value]) => [label, String(value || "").trim()]).filter(([, value]) => value && value !== "-")
    .map(([label, value]) => `<li>${label} <strong>${esc(value)}</strong></li>`).join("");
}

// between: for a flight of a Connection, its times at the airports that the closed pass leaves out.
// id: of this flight on this pass, as other passes can have the same flight.
export function liveStatus(flight, { id, status, lookup, note, date, refreshing, waiting, between = "" }) {
  const known = facts(lookup);
  const number = esc(flight.flightNumber);
  const head = [between && `<strong>${number}</strong>`, status && `<span class="live-status ${statusClass(status)}">${esc(status)}</span>`, between].filter(Boolean).join(" ");
  return `<div class="live">${head ? `<p>${head}</p>` : ""}${known ? `<ul>${known}</ul>` : ""}
${number ? `<p><button type="button" class="btn btn-ghost btn-xs today-refresh-btn" id="refresh-${esc(String(id).replace(/\s+/g, "-"))}" data-flight-number="${number}" data-flight-date="${esc(date)}"${refreshing || waiting ? ' aria-disabled="true"' : ""}>${refreshing ? "Refreshing…" : "Refresh status"}<span class="visually-hidden"> of ${number}</span></button> <span class="hint">${esc(note)}</span></p>` : ""}</div>`;
}
