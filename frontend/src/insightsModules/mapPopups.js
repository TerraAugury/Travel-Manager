// The texts on the map: what a tap on a line or badge shows, and the badges.
import { esc } from "../html.js";
import { countLegs } from "../rows.js";

function buildFlightsList(flights) {
  const lines = (flights || [])
    .slice()
    .sort((a, b) => a.date - b.date)
    .slice(0, 8)
    .map((flight) => {
      const dt = new Date(`${flight.listDay}T12:00`).toLocaleDateString();
      const label = [String(flight.airline || "").trim(), String(flight.flightNumber || "").trim()].filter(Boolean).join(" ") || (flight.kind === "train" ? "Train" : "Flight");
      return `<div style="margin-top:4px;"><span style="font-weight:600;">${esc(label)}</span>${dt ? ` &ndash; ${esc(dt)}` : ""}</div>`;
    })
    .join("");
  return { lines, more: Math.max(0, (flights || []).length - 8) };
}

export function popupHtml({ depCity, arrCity, flights, countsHtml }) {
  const pax = Array.from(new Set((flights || []).flatMap((flight) => flight.paxNames || []))).sort((a, b) => a.localeCompare(b));
  const { lines, more } = buildFlightsList(flights);
  return `<div style="min-width:200px;max-width:260px;line-height:1.35;word-break:break-word;"><div style="font-weight:800;">${esc(depCity)} &rarr; ${esc(arrCity)}</div><div style="margin-top:4px;">${countLegs(flights || [])}</div>${countsHtml ? `<div style="margin-top:6px;color:#6b7280;font-size:12px;">${countsHtml}</div>` : ""}${pax.length ? `<div style="margin-top:8px;"><b>Passengers:</b> ${esc(pax.join(", "))}</div>` : ""}${lines ? `<div style="margin-top:10px;">${lines}</div>` : ""}${more ? `<div style="margin-top:6px;color:#6b7280;">+${more} more</div>` : ""}</div>`;
}

export function badgeHtml(count, text) {
  return `<div class="route-count-badge"><div class="route-count-num">${count}</div><div class="route-count-sub">${esc(text)}</div></div>`;
}
// The airports that were flown, as a city can have several. The names of stations are too long for a badge.
export const badgeText = ([leg]) => (!leg ? "" : leg.kind === "train" ? "by train" : `${leg.departureCode}→${leg.arrivalCode}`);
