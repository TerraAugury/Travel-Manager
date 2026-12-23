// Runs the real bootstrap() on a minimal fake DOM and an in-memory server, for upcomingActions.test.js.
import { register } from "node:module";
import { trainRecord } from "./trains.js";

// insights.js imports its screens by site path ("/src/..."): map those to this checkout.
const ROOT = new URL("..", import.meta.url).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (spec, context, next) =>
  next(spec.startsWith("/src/") ? ${JSON.stringify(ROOT)} + spec.slice(1) : spec, context);`)}`);

class FakeElement {
  constructor(id = "") {
    const classes = new Set();
    Object.assign(this, { id, value: "", checked: false, textContent: "", innerHTML: "", dataset: {}, style: {}, attributes: {}, listeners: {} });
    this.classList = {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, on = !classes.has(name)) => { if (on) classes.add(name); else classes.delete(name); return on; }
    };
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type) { for (const fn of this.listeners[type] || []) fn({ target: this, preventDefault() {}, stopPropagation() {} }); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest(selector) { return this.attributes[selector.slice(1, -1)] ? this : null; }
  appendChild() {}
  append() {}
  insertAdjacentHTML() {}
  contains() { return false; }
  reset() {}
  focus() { document.activeElement = this; }
}

// An element the app creates finds the parts of its own markup: one fake per selector.
class CreatedElement extends FakeElement {
  parts = new Map();
  querySelector(selector) {
    if (!this.parts.has(selector)) this.parts.set(selector, new FakeElement());
    return this.parts.get(selector);
  }
  querySelectorAll(selector) { return [this.querySelector(selector)]; }
}
const created = [];

const elements = new Map();
export function el(id) {
  if (id === "upcoming-passenger") return null;
  if (!elements.has(id)) elements.set(id, new FakeElement(id));
  return elements.get(id);
}

const FORM_FIELDS = { "flight-overlay": ["flight-number", "flight-dep-time"], "hotel-overlay": ["hotel-name"] };
for (const [id, fields] of Object.entries(FORM_FIELDS)) {
  el(id).querySelectorAll = () => fields.map(el);
  el(id).querySelector = (selector) => (selector === "[role=dialog]" ? el(`${id}-dialog`) : selector.startsWith("input") ? el(fields[0]) : null);
}
let pageListeners = [];
function firePage(type, event) { for (const [on, fn] of [...pageListeners]) if (on === type) fn({ preventDefault() {}, ...event }); return settle(); }
export function pressEscape() { return firePage("keydown", { key: "Escape" }); }
export function tapOutside() { el("backdrop").dispatch("click"); return settle(); }
export function forgetPageListeners() { pageListeners = []; el("backdrop").listeners = {}; }

export const tabs = ["trips", "today", "daycount", "map"].map((screen) => Object.assign(el(`tab-${screen}`), { dataset: { screen }, attributes: { "data-screen": screen }, closest: (selector) => (selector === ".tab-btn" ? el(`tab-${screen}`) : null) }));
export const pressTab = (tab) => firePage("click", { target: tab });
const FOUND = { ".overlay-backdrop": [el("backdrop")], ".tab-btn": tabs };

export const alerts = [];
Object.assign(globalThis, {
  Element: FakeElement, HTMLElement: FakeElement, ResizeObserver: class { observe() {} },
  window: { alert: (message) => alerts.push(message) },
  document: {
    getElementById: el, body: new FakeElement("body"), contains: () => false,
    createElement() { const element = new CreatedElement(); created.push(element); return element; },
    addEventListener(type, fn) { pageListeners.push([type, fn]); },
    removeEventListener(type, fn) { pageListeners = pageListeners.filter(([on, other]) => on !== type || other !== fn); },
    querySelector: () => null, querySelectorAll: (selector) => FOUND[selector] || []
  }
});

// trips: [{ id, name, start_date, end_date, flights: [API rows] }]. slowTrip answers late.
export const server = { trips: [], requests: [], slowTrip: "" };
function exportRecord(row) {
  const side = (name) => ({ iata: row[`${name}_airport_code`], scheduled: row[`${name}_scheduled`], scheduledLocal: row[`${name}_scheduled_local`], timezone: row[`${name}_timezone`] });
  return { id: row.id, pnr: row.pnr, createdAt: row.created_at, paxNames: row.passenger_names, route: { flightNumber: row.flight_number, departure: side("departure"), arrival: side("arrival") } };
}
function reply(method, path, body) {
  if (method === "POST" && path === "/trips") {
    const trip = { id: `new${server.trips.length}`, name: body?.name || "New", start_date: null, end_date: null, flights: [] };
    server.trips.push(trip);
    return trip;
  }
  if (method === "PATCH" && /^\/trips\/[^/]+$/.test(path)) {
    const trip = server.trips.find((row) => row.id === path.split("/")[2]);
    return trip ? Object.assign(trip, body) : null;
  }
  const [, into] = /^\/trips\/([^/]+)\/merge$/.exec(path) || [];
  if (into) {
    const [target, source] = [into, body.sourceTripId].map((id) => server.trips.find((row) => row.id === id));
    target.flights.push(...source.flights);
    server.trips = server.trips.filter((row) => row !== source);
    return target;
  }
  if (path === "/trips/shares") return { items: server.shares || [] };
  if (path === "/auth/me") return { token: "tok", user: { id: "u1", email: "user@example.com" } };
  if (path === "/trips") return { items: server.trips.map(({ flights, ...trip }) => trip) };
  if (method === "PUT" && path === "/sync/trips") {
    server.trips = body.map((trip, index) => ({ id: `imported${index}`, name: trip.name, flights: [] }));
    return { importedTrips: body.length, items: body };
  }
  if (path === "/flights/today") return { flights: server.today || [] };
  if (path === "/sync/trips") return server.trips.map((trip) => ({ id: trip.id, name: trip.name, records: trip.flights.map(exportRecord), trains: (trip.trains || []).map(trainRecord), hotels: [] }));
  const [, tripId, kind, flightId] = /^\/trips\/([^/]+)\/(\w+)(?:\/(.+))?$/.exec(path) || [];
  const trip = server.trips.find((row) => row.id === tripId);
  if (kind === "hotels") {
    const hotel = trip?.hotels?.find((row) => row.id === flightId);
    if (hotel && method === "DELETE") trip.hotels = trip.hotels.filter((row) => row !== hotel);
    else if (hotel) Object.assign(hotel, { hotel_name: body.hotelName, payment_type: body.paymentType });
    return hotel || (flightId ? null : { items: trip?.hotels || [] });
  }
  if (kind === "trains") {
    if (method === "POST" || method === "PATCH") server.sent = body;
    if (method === "DELETE") trip.trains = trip.trains.filter((row) => row.id !== flightId);
    return { items: trip?.trains || [] };
  }
  if (kind === "passengers") return { items: trip?.passengers || [] };
  if (kind !== "flights") return { items: [] };
  if (method === "GET") return { items: trip?.flights || [] };
  if (method === "POST") {
    const row = { id: `saved${trip.flights.length}`, flight_number: body.flightNumber, passenger_names: body.passengerNames || [], created_at: "2026-01-01 08:00:00" };
    trip.flights.push(row);
    return row;
  }
  const flight = trip?.flights.find((row) => row.id === flightId);
  if (!flight) return null;
  if (method === "DELETE") trip.flights = trip.flights.filter((row) => row !== flight);
  return flight;
}
globalThis.fetch = async (url, { method = "GET", body: sent } = {}) => {
  if (url.startsWith("/src/")) return { ok: true, headers: new Map([["content-type", "text/javascript"]]) };
  const path = url.replace(/^\/api/, "");
  if (method !== "GET") server.requests.push(`${method} ${path}`);
  if (server.slowTrip && path.startsWith(`/trips/${server.slowTrip}/`)) await settle(20);
  const body = reply(method, path, sent && JSON.parse(sent));
  // Like the Worker: a flight that is not in the Trip of the URL is a 404.
  return { ok: body !== null, status: body === null ? 404 : 200, text: async () => JSON.stringify(body || { error: "Flight not found." }) };
};

export const settle = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));

// Presses a button of a rendered card in the selected Trip, e.g. ("edit-hotel", "h1").
export function pressCard(name, id) {
  const list = el("trip-events-list");
  if (!list.innerHTML.includes(`data-${name}="${id}"`)) throw new Error(`No ${name} button for ${id}`);
  const button = new FakeElement();
  button.attributes = { [`data-${name}`]: id };
  button.dataset = { [name.replace(/-(.)/g, (_, letter) => letter.toUpperCase())]: id };
  return list.onclick({ target: button });
}
// Presses Edit or Delete ("edit" | "del") on a rendered Upcoming card, with that card's own Trip id.
export function pressUpcoming(kind, flightId, record = "flight") {
  const list = el("upcoming-list");
  const tripId = new RegExp(`data-${kind}-${record}="${flightId}" data-trip-id="([^"]+)"`).exec(list.innerHTML)?.[1];
  if (!tripId) throw new Error(`${flightId} is not listed in Upcoming`);
  const button = new FakeElement();
  button.attributes = { [`data-${kind}-${record}`]: flightId, "data-trip-id": tripId };
  list.onclick({ target: button });
}

const openQuestion = () => created.find((element) => element.className?.startsWith("confirm-overlay") && element.getAttribute("aria-hidden") === "false");
// The text of the confirm dialog that is open, or "".
export const question = () => openQuestion()?.querySelector(".confirm-message").textContent || "";
export const questionTitle = () => openQuestion()?.querySelector(".confirm-title").textContent || "";
export const questionYes = () => openQuestion()?.querySelector("[data-confirm-ok]").textContent || "";
async function answer(selector) {
  if (!question()) throw new Error("No confirm dialog is open");
  openQuestion().querySelector(selector).dispatch("click");
  await settle();
}
export const answerYes = () => answer("[data-confirm-ok]");
export const answerNo = () => answer("[data-confirm-cancel]");
export function typeDeparture() { el("flight-dep-time").value = "2999-02-03T10:00"; }
export function setPastTripsSwitch(on) {
  el("show-past-trips").checked = on;
  el("show-past-trips").dispatch("change");
}
