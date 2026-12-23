import { TOKEN_STORAGE_KEY, FLIGHT_PROVIDER_STORAGE_KEY } from "./config.js";
import { getLocalStorage } from "./storage.js";
import { isoDay, todayDay } from "./flight.js";

const state = {
  token: null,
  user: null,
  trips: [],
  selectedTripId: null,
  loadingTripId: null, // chosen, but its flights, trains and hotels are not here yet
  flights: [],
  trains: [],
  hotels: [],
  passengers: [],
  tripPassenger: "", // the only one the Trips screen shows; see tripFilter.js
  showPastTrips: false,
  flightProvider: "aerodatabox",
  isBootstrapping: true
};

function getSessionStorage() {
  try {
    if (typeof window === "undefined") return null;
    return window.sessionStorage || null;
  } catch {
    return null;
  }
}

export function getState() {
  return state;
}

export function loadToken() {
  const storage = getSessionStorage();
  state.token = storage?.getItem(TOKEN_STORAGE_KEY) || null;
  return state.token;
}

export function setToken(token) {
  const storage = getSessionStorage();
  state.token = token || null;
  if (state.token) {
    storage?.setItem(TOKEN_STORAGE_KEY, state.token);
  } else {
    storage?.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function setUser(user) {
  if (user?.id !== state.user?.id) state.tripPassenger = "";
  state.user = user || null;
}

export function setBootstrapping(isBootstrapping) {
  state.isBootstrapping = !!isBootstrapping;
}

function clearSelection() {
  Object.assign(state, { selectedTripId: null, flights: [], trains: [], hotels: [], passengers: [], tripPassenger: "" });
}

export function setTrips(trips) {
  state.trips = Array.isArray(trips) ? trips : [];
  if (!state.selectedTripId) return;
  const selectedTrip = state.trips.find((trip) => trip.id === state.selectedTripId);
  if (!selectedTrip || (!state.showPastTrips && isPastTrip(selectedTrip))) {
    state.selectedTripId = getVisibleTrips(state.trips)[0]?.id || null;
    if (!state.selectedTripId) clearSelection();
  }
}

export function setSelectedTripId(tripId) {
  const requested = tripId || null;
  if (!requested) {
    clearSelection();
    return;
  }
  const requestedTrip = state.trips.find((trip) => trip.id === requested);
  if (!requestedTrip) {
    clearSelection();
    return;
  }
  if (state.showPastTrips || !isPastTrip(requestedTrip)) {
    state.selectedTripId = requested;
    return;
  }
  state.selectedTripId = getVisibleTrips(state.trips)[0]?.id || null;
  if (!state.selectedTripId) clearSelection();
}

export function setLoadingTripId(tripId) {
  state.loadingTripId = tripId;
}

export function isTripLoading() {
  return !!state.loadingTripId && state.loadingTripId === state.selectedTripId;
}

export function setFlights(flights) {
  state.flights = Array.isArray(flights) ? flights : [];
}

export function setTrains(trains) {
  state.trains = Array.isArray(trains) ? trains : [];
}

export function setHotels(hotels) {
  state.hotels = Array.isArray(hotels) ? hotels : [];
}

export function setPassengers(passengers) {
  state.passengers = Array.isArray(passengers) ? passengers : [];
}

export function setTripPassenger(name) {
  state.tripPassenger = name;
}

export function isPastTrip(trip, referenceDate = todayDay()) {
  const lastDay = isoDay(trip?.end_date) || isoDay(trip?.start_date);
  if (!lastDay || !referenceDate) return false;
  return lastDay < referenceDate;
}

export function getVisibleTrips(trips = state.trips) {
  const rows = Array.isArray(trips) ? trips : [];
  if (state.showPastTrips) return rows;
  return rows.filter((trip) => !isPastTrip(trip));
}

export function setShowPastTrips(showPastTrips) {
  state.showPastTrips = !!showPastTrips;
}

export function getShowPastTrips() {
  return state.showPastTrips;
}

export function loadFlightProvider() {
  const raw = getLocalStorage()?.getItem(FLIGHT_PROVIDER_STORAGE_KEY) || "";
  state.flightProvider = raw === "flightera" ? raw : "aerodatabox";
  return state.flightProvider;
}

export function setFlightProvider(provider) {
  const value = provider === "flightera" ? provider : "aerodatabox";
  state.flightProvider = value;
  getLocalStorage()?.setItem(FLIGHT_PROVIDER_STORAGE_KEY, value);
}

export function getFlightProvider() {
  return state.flightProvider;
}
