// Opens the real app with some flights, for the tests of Days and Map: with a map library that only remembers.
import { el, server } from "./fakeApp.js";
import { openApp } from "./fakeDevice.js";

export function flight(id, day, from, to, ...names) {
  return {
    id, flight_number: `XX${id}`, passenger_names: names, created_at: `2024-01-01 08:00:${id.padStart(2, "0")}`,
    departure_airport_code: from, arrival_airport_code: to, departure_scheduled: `${day}T10:00:00.000Z`, departure_scheduled_local: `${day}T10:00`
  };
}

export async function openWith(...flights) {
  server.trips = [{ id: "t1", name: "Trip", start_date: null, end_date: null, flights }];
  await openApp();
}

export function choose(id, value) { el(id).value = value; el(id).dispatch("change"); }
export const years = (screen) => [...el(`${screen}-year-list`).innerHTML.matchAll(/data-year="(\d+)" aria-pressed="(\w+)"/g)].map(([, year, on]) => (on === "true" ? `[${year}]` : year)).join(" ");
export function pressYear(screen, year) {
  if (!years(screen).includes(year)) throw new Error(`No button for ${year}`);
  const button = Object.assign(new Element(), { attributes: { "data-year": String(year) } });
  for (const fn of el(`${screen}-year-list`).listeners.click) fn({ target: button });
}

const observers = [];
globalThis.ResizeObserver = class {
  constructor(fn) { this.fn = fn; }
  observe(element) { observers.push([element, this.fn]); }
};
// What the browser does when an element is shown, hidden or resized.
export function resize(element, width) {
  Object.assign(element, { clientWidth: width });
  for (const [observed, fn] of observers) if (observed === element) fn();
}

export const map = { zoom: 6, fits: 0, sizes: 0, lines: [], badges: [] };
const point = (x, y) => ({ x, y });
const pixels = ({ lat, lng }) => point(lng * 0.7 * 2 ** map.zoom, lat * -0.7 * 2 ** map.zoom);
const place = ({ x, y }) => ({ lat: y / -0.7 / 2 ** map.zoom, lng: x / 0.7 / 2 ** map.zoom });
function layer(items = []) {
  return { items, addTo(to) { to.items?.push(this); return this; }, clearLayers() { items.length = 0; }, getBounds: () => ({ isValid: () => items.length > 0 }) };
}
const shape = (options) => ({ options, style: {}, bindPopup(text) { this.popup = text; return this; }, addTo(to) { to.items?.push(this); return this; }, getElement() { return this; }, remove() {} });
let groups = [];
window.L = {
  map: () => ({
    createPane: () => ({ style: {} }), setView() {}, on() {}, getZoom: () => map.zoom,
    fitBounds() { map.fits += 1; }, invalidateSize() { map.sizes += 1; },
    project: pixels, unproject: place, latLngToContainerPoint: pixels, containerPointToLatLng: place
  }),
  tileLayer: () => layer(), point, latLng: (lat, lng) => ({ lat, lng }),
  featureGroup() { groups = [layer(map.lines = [])]; return groups[0]; },
  layerGroup() { const group = layer(); groups.push(group); if (groups.length === 3) map.badges = group.items; return group; },
  polyline: (arc, options) => shape(options), circleMarker: (at, options) => shape(options), marker: (at, options) => shape(options), divIcon: (options) => options
};
export const badgeTexts = () => map.badges.map(({ options }) => options.icon.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).filter((text) => /\d/.test(text));
