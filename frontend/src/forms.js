import { getState } from "./state.js";
import { isoDay, toFlight } from "./flight.js";
import { toTrain } from "./train.js";
import { rememberTimezones, timezoneFor, validateFlightSave } from "./flightFallbackState.js";
import { setFields } from "./html.js";
import { readPassengers, showPassengers } from "./passengerPicker.js";

function textValue(id) {
  return (document.getElementById(id)?.value || "").trim();
}

function dateValue(id) {
  return document.getElementById(id)?.value || null;
}

function intValue(id, fallback = 1) {
  const value = Number.parseInt(document.getElementById(id)?.value || "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function minIsoDay(current, candidate) {
  if (!candidate) return current;
  return !current || candidate < current ? candidate : current;
}

function maxIsoDay(current, candidate) {
  if (!candidate) return current;
  return !current || candidate > current ? candidate : current;
}

// The first and last day of what is in the selected Trip.
export function tripRange() {
  const { flights: allFlights, trains: allTrains, hotels: allHotels, selectedTripId } = getState();
  // Just after another Trip was selected, these are still those of the one before.
  const [flights, trains, hotels] = [allFlights, allTrains, allHotels].map((rows) => (rows || []).filter((row) => !row.trip_id || row.trip_id === selectedTripId));
  let start = "";
  let end = "";
  for (const { day: dep, arrivalDay: arr } of [...flights.map((row) => toFlight(row)), ...trains.map((row) => toTrain(row))]) {
    start = minIsoDay(start, dep || arr);
    end = maxIsoDay(end, arr || dep);
  }
  for (const hotel of hotels) {
    const checkIn = isoDay(hotel?.check_in_date);
    const checkOut = isoDay(hotel?.check_out_date);
    start = minIsoDay(start, checkIn || checkOut);
    end = maxIsoDay(end, checkOut || checkIn);
  }
  return { start, end };
}

export function readCreateTripBody() {
  return { name: textValue("trip-name") };
}

export function readUpdateTripBody() {
  return { name: textValue("trip-edit-name") || undefined };
}

export function fillTripEditor(trip) {
  const name = document.getElementById("trip-edit-name");
  const start = document.getElementById("trip-edit-start");
  const end = document.getElementById("trip-edit-end");
  if (!name) return;
  if (!trip) {
    name.value = "";
    if (start) start.value = "";
    if (end) end.value = "";
    return;
  }
  name.value = trip.name || "";
  const fallback = tripRange();
  if (start) start.value = isoDay(trip.start_date) || fallback.start || "";
  if (end) end.value = isoDay(trip.end_date) || fallback.end || "";
}

let seenFlight = null; // the flight as the form showed it when it was opened

export function fillFlightForm(flight) {
  const { day, departureLocal, arrivalLocal } = toFlight(flight);
  setFields({
    "flight-number": flight?.flight_number || "",
    "flight-airline": flight?.airline || "",
    "flight-pnr": flight?.pnr || "",
    "flight-lookup-date": day,
    "flight-dep-name": flight?.departure_airport_name || "",
    "flight-dep-code": flight?.departure_airport_code || "",
    "flight-arr-name": flight?.arrival_airport_name || "",
    "flight-arr-code": flight?.arrival_airport_code || "",
    "flight-dep-time": departureLocal,
    "flight-arr-time": arrivalLocal
  });
  showPassengers("flight", flight?.passenger_names || []);
  const form = document.getElementById("flight-form");
  if (form && (!flight || flight.id)) rememberTimezones(form, null); // those of the flight before
  if (form) rememberTimezones(form, flight);
  if (!flight || flight.id) seenFlight = flight ? readFlightFields() : null; // a lookup has no id: it is a change, not what was saved
}

// Another travel date for a saved flight moves its times along: only they are saved.
export function moveFlightDay() {
  const day = dateValue("flight-lookup-date");
  const days = Date.parse(day) - Date.parse(dateValue("flight-dep-time")?.slice(0, 10));
  if (!seenFlight || !days) return; // a new flight, the same day, or a date still being typed
  for (const id of ["flight-dep-time", "flight-arr-time"]) {
    if (dateValue(id)) setFields({ [id]: new Date(Date.parse(`${dateValue(id).slice(0, 16)}Z`) + days).toISOString().slice(0, 16) });
  }
}

// The browser then refuses a check-out before the check-in.
export function limitCheckout() {
  const checkout = document.getElementById("hotel-checkout");
  if (!checkout) return;
  checkout.min = document.getElementById("hotel-checkin")?.value || "";
  checkout.dataset.ours = ""; // it was chosen: see followCheckin()
}

export function fillHotelForm(hotel) {
  setFields({
    "hotel-name": hotel?.hotel_name || "",
    "hotel-confirmation": hotel?.confirmation_id || "",
    "hotel-checkin": hotel?.check_in_date ? String(hotel.check_in_date).slice(0, 10) : "",
    "hotel-checkout": hotel?.check_out_date ? String(hotel.check_out_date).slice(0, 10) : "",
    "hotel-pax": String(hotel?.pax_count || 1),
    "hotel-payment": hotel?.payment_type || "prepaid"
  });
  limitCheckout();
  showPassengers("hotel", hotel?.passenger_names || []);
}

// An edit also sends `seen`: the server then changes only what the User did, as others may have edited since.
export function readCreateFlightBody() {
  if (!validateFlightSave()) return null;
  return { ...readFlightFields(), ...(seenFlight && { seen: seenFlight }) };
}

function readFlightFields() {
  const form = document.getElementById("flight-form");
  return {
    flightNumber: textValue("flight-number"),
    airline: textValue("flight-airline") || null,
    pnr: textValue("flight-pnr") || null,
    departureAirportName: textValue("flight-dep-name") || null,
    departureAirportCode: textValue("flight-dep-code") || null,
    arrivalAirportName: textValue("flight-arr-name") || null,
    arrivalAirportCode: textValue("flight-arr-code") || null,
    departureScheduled: dateValue("flight-dep-time"),
    arrivalScheduled: dateValue("flight-arr-time"),
    departureScheduledLocal: dateValue("flight-dep-time"),
    arrivalScheduledLocal: dateValue("flight-arr-time"),
    departureTimezone: timezoneFor(form, "departure", textValue("flight-dep-code")),
    arrivalTimezone: timezoneFor(form, "arrival", textValue("flight-arr-code")),
    passengerNames: readPassengers("flight")
  };
}

export function readCreateHotelBody() {
  return {
    hotelName: textValue("hotel-name"),
    confirmationId: textValue("hotel-confirmation") || null,
    checkInDate: dateValue("hotel-checkin"),
    checkOutDate: dateValue("hotel-checkout"),
    paxCount: intValue("hotel-pax", 1),
    paymentType: textValue("hotel-payment") || "prepaid",
    passengerNames: readPassengers("hotel")
  };
}
