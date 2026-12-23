import { esc } from "../html.js";
import { personColour } from "../people.js";
import { countLegs } from "../rows.js";
import { dedupeFlightsForMap, getPassengerFlights } from "./flightUtils.js";
import { layoutBadgesForZoom, routesText } from "./mapBadgeLayout.js";
import {
  buildGreatCircleArcLatLngs,
  estimateArcSegments,
  getProjectedPolylinePointAtFraction
} from "./mapGeo.js";
import { placeOf, routeOf } from "./mapPlaces.js";
import { badgeHtml, badgeText, popupHtml } from "./mapPopups.js";

const ROUTE_COLORS = ["#D32F2F", "#1565C0", "#2E7D32", "#F57F17", "#6A1B9A", "#00838F", "#E65100", "#37474F"];
function showEmpty(els, text) {
  els["map-empty"].textContent = text;
  els["map-empty"].classList.remove("hidden");
  els["map-warning"].classList.add("hidden");
  els["map-frame"].classList.add("hidden");
  return [];
}
function nextPassengerFlight(trips, passenger, cityIndex) {
  return dedupeFlightsForMap(getPassengerFlights(trips, passenger))
    .find((flight) => flight.date.getTime() >= Date.now() && routeOf(flight, cityIndex));
}
export function repositionBadges({ mapInstance, mapLabelsLayer, badgeData, mapState }) {
  mapLabelsLayer?.clearLayers();
  if (!mapInstance || !mapState?.showBadges) return;
  const zoom = mapInstance.getZoom();
  const candidates = [];
  for (const badge of Array.isArray(badgeData) ? badgeData : []) {
    if (badge.isDimmed) continue;
    const arcPx = (badge.arc || []).map((latLng) => mapInstance.project(window.L.latLng(latLng[0], latLng[1]), zoom));
    const pAB = badge.countAB ? getProjectedPolylinePointAtFraction(arcPx, 1 / 3) : null;
    const pBA = badge.countBA ? getProjectedPolylinePointAtFraction(arcPx, 2 / 3) : null;
    const offset = 12;
    if (pAB && badge.countAB) {
      const llAB = mapInstance.unproject(window.L.point(pAB.point.x - pAB.dir.y * offset, pAB.point.y + pAB.dir.x * offset), zoom);
      const html = badgeHtml(badge.countAB, badge.subAB);
      candidates.push({ latLng: llAB, count: badge.countAB, html, popup: badge.popupForward, routeKey: badge.routeKey });
    }
    if (pBA && badge.countBA) {
      const llBA = mapInstance.unproject(window.L.point(pBA.point.x + pBA.dir.y * offset, pBA.point.y - pBA.dir.x * offset), zoom);
      const html = badgeHtml(badge.countBA, badge.subBA);
      candidates.push({ latLng: llBA, count: badge.countBA, html, popup: badge.popupBack, routeKey: badge.routeKey });
    }
  }
  const visible = layoutBadgesForZoom(candidates, mapInstance, zoom);
  for (const badge of visible) {
    const html = badge.isCluster ? badgeHtml(badge.count, routesText(badge.routeCount)) : badge.html;
    window.L.marker(badge.latLng, { pane: "labelsPane", zIndexOffset: badge.count, icon: window.L.divIcon({ className: "route-count-icon", html, iconSize: [50, 50], iconAnchor: [25, 25] }) })
      .bindPopup(badge.popup).addTo(mapLabelsLayer);
  }
}

// Draws the routes and airports of the selection. Returns what repositionBadges needs.
export function renderMapFlightsLayers({ trips, mapState, els, mapRoutesLayer, mapAirportsLayer, mapLabelsLayer, cityIndex }) {
  const { passenger, nextFlightOnly } = mapState;
  const warnEl = els["map-warning"];
  const allFlights = dedupeFlightsForMap(getPassengerFlights(trips, null));
  const next = nextFlightOnly && nextPassengerFlight(trips, passenger, cityIndex);
  const filtered = nextFlightOnly
    ? [next].filter(Boolean)
    : allFlights.filter((flight) => flight.year === mapState.year && (!passenger || flight.paxNames.includes(passenger)));

  for (const layer of [mapRoutesLayer, mapAirportsLayer, mapLabelsLayer]) layer.clearLayers();
  if (!allFlights.length) return showEmpty(els, "Add a flight or train on the Trips tab to see it on the map.");
  if (nextFlightOnly && !next) return showEmpty(els, `${passenger} has no planned departure. Press All departures to see earlier ones.`);

  const routesMap = new Map();
  const nodesUsed = new Map();
  const missingCodes = new Set();
  const missingStations = new Set(); // typed by hand, so without a location
  let mappedFlights = 0;
  let skippedMissing = 0;
  let skippedSameCity = 0;

  for (const flight of filtered) {
    const dep = placeOf(flight, "departure", cityIndex);
    const arr = placeOf(flight, "arrival", cityIndex);
    for (const [side, place] of [["departure", dep], ["arrival", arr]]) {
      if (place) continue;
      if (flight.kind === "train") missingStations.add(flight[`${side}Name`]);
      else missingCodes.add(String(flight[`${side}Code`] || "").toUpperCase() || `Unknown ${side}`);
    }
    if (!dep || !arr) { skippedMissing += 1; continue; }
    if (dep.key === arr.key) { skippedSameCity += 1; continue; }
    const info = routeOf(flight, cityIndex);
    if (!info) continue;
    mappedFlights += 1;
    nodesUsed.set(dep.key, dep);
    nodesUsed.set(arr.key, arr);
    const bucket = routesMap.get(info.routeKey) || { a: null, b: null, aKey: info.aKey, bKey: info.bKey, flightsAB: [], flightsBA: [] };
    const nodeA = dep.key === info.aKey ? dep : arr;
    const nodeB = dep.key === info.aKey ? arr : dep;
    if (!bucket.a) bucket.a = nodeA;
    if (!bucket.b) bucket.b = nodeB;
    if (dep.key === info.aKey) bucket.flightsAB.push(flight);
    else bucket.flightsBA.push(flight);
    routesMap.set(info.routeKey, bucket);
  }

  const routeBuckets = Array.from(routesMap.values()).sort((a, b) => (b.flightsAB.length + b.flightsBA.length) - (a.flightsAB.length + a.flightsBA.length));
  const unknownStations = missingStations.size ? `Missing location for: ${[...missingStations].sort().join(", ")}.` : "";
  if (!routeBuckets.length && unknownStations) return showEmpty(els, `There is nothing to show on the map yet. ${unknownStations} Edit the train and pick its station from the list.`);
  if (!routeBuckets.length) return showEmpty(els, "The map does not know the airports of these flights. Check their codes on the Trips tab.");

  els["map-empty"].classList.add("hidden");
  els["map-frame"].classList.remove("hidden");
  const badgeData = [];
  for (let routeIndex = 0; routeIndex < routeBuckets.length; routeIndex += 1) {
    const route = routeBuckets[routeIndex];
    const dep = route.a;
    const arr = route.b;
    const routeKey = `${route.aKey}__${route.bKey}`;
    const assignedColor = ROUTE_COLORS[routeIndex % ROUTE_COLORS.length];
    const isSelected = mapState.routeKey ? mapState.routeKey === routeKey : true;
    const isDimmed = !!mapState.routeKey && !isSelected;
    const lineColor = isDimmed ? "#CBD5E1" : assignedColor;
    const lineOpacity = mapState.routeKey ? (isSelected ? 1 : 0.35) : 0.75;
    const countAB = route.flightsAB.length;
    const countBA = route.flightsBA.length;
    const total = countAB + countBA;
    if (!total) continue;
    const arc = buildGreatCircleArcLatLngs(dep, arr, estimateArcSegments(dep, arr));
    const countsHtml = `${esc(dep.city)} &rarr; ${esc(arr.city)}: <b>${countAB}</b> &nbsp;|&nbsp; ${esc(arr.city)} &rarr; ${esc(dep.city)}: <b>${countBA}</b>`;
    const popupAll = popupHtml({ depCity: dep.city, arrCity: arr.city, flights: route.flightsAB.concat(route.flightsBA), countsHtml });
    const popupForward = popupHtml({ depCity: dep.city, arrCity: arr.city, flights: route.flightsAB });
    const popupBack = popupHtml({ depCity: arr.city, arrCity: dep.city, flights: route.flightsBA });
    const weight = Math.min(9, 3 + Math.log2(total + 1));
    const dashArray = route.flightsAB.concat(route.flightsBA)[0].kind === "train" ? "10 10" : undefined;
    const inPersonColour = passenger && !isDimmed;
    // People's colours are made for dark surfaces: a dark edge keeps them readable on the light map.
    if (inPersonColour) window.L.polyline(arc, { color: "#0f172a", weight: weight + 4, dashArray, interactive: false, pane: "routesPane" }).addTo(mapRoutesLayer);
    const line = window.L.polyline(arc, { color: lineColor, weight, dashArray, opacity: inPersonColour ? 1 : lineOpacity, pane: "routesPane" }).bindPopup(popupAll).addTo(mapRoutesLayer);
    if (inPersonColour) line.getElement().style.stroke = personColour(passenger); // a CSS variable works in a style only

    badgeData.push({
      arc,
      countAB,
      countBA,
      popupForward,
      popupBack,
      subAB: badgeText(route.flightsAB),
      subBA: badgeText(route.flightsBA),
      routeKey,
      isDimmed
    });
  }

  for (const node of nodesUsed.values()) {
    const codes = (node.airports || []).map((airport) => airport.code).filter(Boolean).sort();
    window.L.circleMarker([node.lat, node.lon], { pane: "airportsPane", radius: 6, color: "#1A237E", weight: 1, fillColor: "#1A237E", fillOpacity: 0.9 })
      .bindPopup(`<b>${esc(node.city)}</b>${codes.length ? `<div style="margin-top:6px;color:#6b7280;">${esc(codes.join(", "))}</div>` : ""}`)
      .addTo(mapAirportsLayer);
  }

  const warningParts = [];
  if (skippedMissing > 0) warningParts.push(`${skippedMissing} missing coordinates were skipped.`);
  if (missingCodes.size) warningParts.push(`Missing coordinates for: ${Array.from(missingCodes).filter(Boolean).sort().join(", ")}.`);
  if (unknownStations) warningParts.push(unknownStations);
  if (skippedSameCity > 0) warningParts.push(`${skippedSameCity} within the same city were skipped.`);
  const all = new Set(filtered.map(({ kind }) => kind)).size > 1 ? `${filtered.length} flights and trains` : countLegs(filtered);
  if (warningParts.length) {
    warnEl.classList.remove("hidden");
    warnEl.textContent = `Showing ${mappedFlights} of ${all} on the map. ${warningParts.join(" ")}`;
  } else {
    warnEl.classList.add("hidden");
    warnEl.textContent = "";
  }
  return badgeData;
}
