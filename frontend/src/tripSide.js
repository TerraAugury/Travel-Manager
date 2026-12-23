// Beside a Trip on wide screens: its map, its nights, and its booking codes. Phones have no room for it.
import { compareFlights, isoDay, todayDay, toFlight } from "./flight.js";
import { esc, eventElement } from "./html.js";
import { buildCityIndexFromAirportCoords, buildGreatCircleArcLatLngs, estimateArcSegments } from "./insightsModules/mapGeo.js";
import { routeOf } from "./insightsModules/mapPlaces.js";
import { copyButton, copyClicked, count } from "./rows.js";
import { toTrain } from "./train.js";
import { isFor } from "./tripFilter.js";
import { missingReturns, staysOf } from "./tripNights.js";

const DAYS = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const WORDS = { hotel: "with a hotel", way: "on the way", none: "without a hotel", gap: "still without a hotel" };
const range = (from, to) => DAYS.formatRange(new Date(from), new Date(to));
const wide = globalThis.window?.matchMedia?.("(min-width: 900px)");

// gapsFrom: the day from which a night without a hotel is a gap to fill, and stands out.
function stayRow({ from, to, nights: kinds }, gapsFrom) {
  const dayOf = (i) => new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10);
  const nights = kinds.map((kind, i) => (kind === "none" && gapsFrom && dayOf(i) >= gapsFrom ? "gap" : kind));
  const runs = [];
  for (const kind of nights) {
    if (runs.at(-1)?.kind === kind) runs.at(-1).number += 1;
    else runs.push({ kind, number: 1 });
  }
  const [none, gaps] = ["none", "gap"].map((which) => nights.filter((kind) => kind === which).length);
  const said = runs.map(({ kind, number }) => `${count(number, "night")} ${WORDS[kind]}`).join(", ");
  const way = nights.filter((kind) => kind === "way").length;
  return `<li class="stay"><p><strong>${range(from, to)}</strong> <span>${count(nights.length, "night")}${way ? `, ${way} on the way` : ""}${none ? `, ${none === nights.length ? "no hotel" : `${none} without a hotel`}` : ""}${gaps ? `, <b>${gaps} still without a hotel</b>` : ""}</span></p>
<div class="nights" role="img" aria-label="${said}">${runs.map(({ kind, number }) => `<i class="${kind}" style="flex-grow: ${number}"></i>`).join("")}</div></li>`;
}

// One row per code: what it books, in the order of the Trip.
export function bookingCodes(legs, hotels) {
  const codes = new Map();
  const add = (code, what) => { if (code) codes.set(code, [...new Set([...(codes.get(code) || []), what])]); };
  for (const leg of legs) add(leg.pnr, leg.flightNumber || "Flight");
  for (const hotel of hotels) add(hotel.confirmation_id, hotel.hotel_name);
  return [...codes].map(([code, what]) => ({ code, what: what.join(", ") }));
}

// passenger: whose nights, way back and codes, "" for everyone's. A hotel without Passengers may be theirs: they do not lack one.
export function sideHtml(legs, allHotels, today = todayDay(), passenger = "") {
  const hotels = allHotels.filter(({ passenger_names: names }) => !names?.length || isFor(passenger, names));
  const codes = bookingCodes(legs.filter((leg) => isFor(passenger, leg.passengers)), hotels.filter((hotel) => isFor(passenger, hotel.passenger_names)));
  const stays = staysOf(legs, hotels, passenger);
  // Without any hotel, people stay with friends or in a place of their own. What is over needs none.
  const gapsFrom = hotels.length ? today : "";
  const isOver = ![...legs.map((leg) => leg.arrivalDay || leg.day), ...hotels.map((hotel) => isoDay(hotel.check_out_date))].some((day) => day >= today);
  const returns = isOver ? [] : missingReturns(legs, passenger);
  return `${returns.map(({ city, names }) => `<p class="hint">No way back to ${esc(city)} yet${names.length ? `: ${esc(names.join(", "))}` : ""}</p>`).join("")}
${stays.length ? `<section><h3>Nights</h3><ul>${stays.map((stay) => stayRow(stay, gapsFrom)).join("")}</ul></section>` : ""}
${codes.length ? `<section><h3>Booking codes</h3><ul>${codes.map(({ code, what }) => `<li class="code-row"><strong>${esc(code)}</strong> <span>${esc(what)}</span> ${copyButton(code, "Copy", `<span class="visually-hidden">${esc(code)} </span>`)}</li>`).join("")}</ul></section>` : ""}`;
}

const cities = buildCityIndexFromAirportCoords();
let map = null;
let lines = null;
let drawn = "";

function fit() {
  if (!map.getContainer().clientWidth || !lines.getBounds().isValid()) return;
  map.invalidateSize(false);
  map.fitBounds(lines.getBounds(), { padding: [28, 28], maxZoom: 9, animate: false });
}

function openMap(box) {
  const L = window.L;
  if (typeof L?.map !== "function") return false;
  // A picture, not a tool: the Map tab is for looking around.
  map = L.map(box, { zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, touchZoom: false });
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
  map.setView([20, 0], 2);
  lines = L.featureGroup().addTo(map);
  new ResizeObserver(fit).observe(box);
  return true;
}

function drawMap(legs) {
  const box = document.getElementById("trip-map");
  const routes = new Map();
  for (const leg of legs) {
    const route = routeOf(leg, cities);
    if (route) routes.set(route.routeKey, { ...route, train: leg.kind === "train" });
  }
  box.classList.toggle("hidden", !routes.size);
  const key = [...routes].map(([route, { train }]) => `${route} ${train}`).join("|");
  if (key === drawn) return;
  if (routes.size && !map && !openMap(box)) return box.classList.add("hidden");
  drawn = key;
  lines?.clearLayers();
  box.removeAttribute("aria-label");
  if (!routes.size) return;
  const places = new Map([...routes.values()].flatMap(({ dep, arr }) => [[dep.key, dep], [arr.key, arr]]));
  for (const { dep, arr, train } of routes.values()) {
    window.L.polyline(buildGreatCircleArcLatLngs(dep, arr, estimateArcSegments(dep, arr)), { className: "trip-line", weight: 2.5, dashArray: train ? "2 7" : undefined, interactive: false }).addTo(lines);
  }
  for (const { lat, lon } of places.values()) window.L.circleMarker([lat, lon], { className: "trip-place", radius: 5, weight: 2, fillOpacity: 1, interactive: false }).addTo(lines);
  box.setAttribute("aria-label", `Map of ${[...places.values()].map(({ city }) => city).join(", ")}`);
  fit();
}

let shown = null;
let written = "";
// trip: { flights, trains, hotels, passenger }, or null while there is none to show.
export function renderTripSide(trip) {
  shown = trip;
  const side = document.getElementById("trip-side");
  if (!side || !wide) return;
  const legs = trip ? [...(trip.flights || []).map((row) => toFlight(row)), ...(trip.trains || []).map((row) => toTrain(row))].sort(compareFlights) : [];
  const hotels = trip?.hotels || [];
  side.classList.toggle("hidden", !wide.matches || !(legs.length || hotels.length));
  if (trip && !wide.matches) return;
  drawMap(legs.filter((leg) => isFor(trip?.passenger, leg.passengers))); // without a Trip: empties it, as the next User may be someone else
  const facts = document.getElementById("trip-side-facts");
  const html = sideHtml(legs, hotels, undefined, trip?.passenger);
  if (html !== written) facts.innerHTML = written = html; // or the focus would be lost on every redraw
  facts.onclick = (event) => copyClicked(eventElement(event));
}
wide?.addEventListener("change", () => renderTripSide(shown));
