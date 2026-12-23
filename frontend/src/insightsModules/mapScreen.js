import { eventElement } from "../html.js";
import { dedupeFlightsForMap, getPassengerFlights } from "./flightUtils.js";
import { renderMapControls } from "./mapControls.js";
import { buildCityIndexFromAirportCoords } from "./mapGeo.js";
import { placeOf } from "./mapPlaces.js";
import { renderMapFlightsLayers, repositionBadges } from "./mapRender.js";
import { bindYears } from "./yearButtons.js";

const IDS = ["map-passenger", "map-route", "map-year-list", "map-empty", "map-warning", "map-frame", "map-canvas", "map-fullscreen-btn", "map-badges-btn", "map-next-flight-btn"];
const start = () => ({ passenger: null, routeKey: null, year: new Date().getFullYear(), showBadges: true, fullscreen: false, nextFlightOnly: false });

export function createMapScreen() {
  const els = Object.fromEntries(IDS.map((id) => [id, document.getElementById(id)]));
  const cityIndex = buildCityIndexFromAirportCoords();
  let trips = [];
  let state = start();
  let mapInstance = null;
  let layers = null;
  let badgeData = [];
  let currentLocMarker = null;

  function ensureMapInitialized() {
    if (mapInstance) return true;
    const L = window.L;
    if (typeof L?.map !== "function") return false;
    mapInstance = L.map(els["map-canvas"], { zoomControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapInstance);
    for (const [name, z] of [["routesPane", 300], ["airportsPane", 450], ["labelsPane", 500]]) mapInstance.createPane(name).style.zIndex = z;
    layers = {
      mapRoutesLayer: L.featureGroup().addTo(mapInstance),
      mapAirportsLayer: L.layerGroup().addTo(mapInstance),
      mapLabelsLayer: L.layerGroup().addTo(mapInstance)
    };
    mapInstance.setView([20, 0], 2);
    mapInstance.on("moveend", placeBadges);
    // Its size changes when the tab opens, in full screen, and when the phone is turned.
    new ResizeObserver(fitRoutes).observe(els["map-canvas"]);
    return true;
  }

  function placeBadges() {
    repositionBadges({ mapInstance, mapLabelsLayer: layers.mapLabelsLayer, badgeData, mapState: state });
  }

  function fitRoutes() {
    const bounds = layers.mapRoutesLayer.getBounds();
    if (!els["map-canvas"].clientWidth || !bounds.isValid()) return;
    mapInstance.invalidateSize(false);
    // The top is kept free for the buttons.
    mapInstance.fitBounds(bounds, { paddingTopLeft: [18, 64], paddingBottomRight: [18, 32], animate: false });
  }

  // A plane or train where the selected Passenger's last one arrived.
  function markCurrentLocation() {
    currentLocMarker?.remove();
    currentLocMarker = null;
    if (!state.passenger) return;
    const now = new Date();
    const last = dedupeFlightsForMap(getPassengerFlights(trips, state.passenger)).filter((f) => f.date <= now).sort((a, b) => b.date - a.date)[0];
    const node = placeOf(last, "arrival", cityIndex);
    if (!node) return;
    currentLocMarker = window.L.marker([node.lat, node.lon], {
      pane: "labelsPane", zIndexOffset: 9999,
      icon: window.L.divIcon({ className: "map-current-badge", html: `<span class="icon">${last.kind === "train" ? "\u{1F686}" : "\u2708\uFE0F"}</span>`, iconSize: null, iconAnchor: [12, 18] })
    }).addTo(mapInstance);
  }

  function drawFlights() {
    if (!ensureMapInitialized()) {
      els["map-empty"].textContent = "The map did not load. Check your connection, then reload the page.";
      els["map-empty"].classList.remove("hidden");
      els["map-frame"].classList.add("hidden");
      els["map-warning"].classList.add("hidden");
      return;
    }
    badgeData = renderMapFlightsLayers({ trips, mapState: state, els, cityIndex, ...layers });
    markCurrentLocation();
    fitRoutes();
    placeBadges();
  }

  function syncButtons() {
    document.body.classList.toggle("map-fullscreen", state.fullscreen);
    // What the map covers cannot be reached with the keyboard either.
    for (const covered of document.querySelectorAll(".topbar, .tab-bar, #map-filters")) covered.inert = state.fullscreen;
    els["map-fullscreen-btn"].textContent = state.fullscreen ? "Exit full screen" : "Full screen";
    els["map-badges-btn"].textContent = state.showBadges ? "Hide badges" : "Show badges";
    els["map-next-flight-btn"].textContent = state.nextFlightOnly ? "All departures" : "Next departure";
    els["map-next-flight-btn"].classList.toggle("hidden", !state.passenger);
  }

  function show(change) {
    Object.assign(state, change);
    renderMapControls({ trips, mapState: state, els, cityIndex });
    drawFlights();
    if (els["map-frame"].classList.contains("hidden")) state.fullscreen = false;
    syncButtons();
  }

  function setFullscreen(on) {
    if (state.fullscreen === on) return;
    state.fullscreen = on;
    syncButtons();
  }

  const selected = (select) => (select.value === "__all__" ? null : select.value || null);
  els["map-passenger"].addEventListener("change", () => {
    const passenger = selected(els["map-passenger"]);
    show({ passenger, nextFlightOnly: Boolean(passenger) && state.nextFlightOnly });
  });
  els["map-route"].addEventListener("change", () => show({ routeKey: selected(els["map-route"]) }));
  bindYears(els["map-year-list"], (year) => show({ year }));
  els["map-badges-btn"].addEventListener("click", () => show({ showBadges: !state.showBadges }));
  els["map-next-flight-btn"].addEventListener("click", () => {
    const nextFlightOnly = !state.nextFlightOnly;
    show({ nextFlightOnly, routeKey: nextFlightOnly ? null : state.routeKey });
  });
  els["map-fullscreen-btn"].addEventListener("click", () => setFullscreen(!state.fullscreen));
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") setFullscreen(false); });
  document.addEventListener("click", (event) => {
    const screen = eventElement(event)?.closest(".tab-btn")?.dataset.screen;
    if (screen && screen !== "map") setFullscreen(false);
  });

  return { render(next) { trips = next; show(); }, reset() { state = start(); } };
}
