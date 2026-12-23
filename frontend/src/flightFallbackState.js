function field(id) {
  return document.getElementById(id);
}

function setValue(id, value) {
  const el = field(id);
  if (el) el.value = value || "";
}

export function setFlightStatus(message) {
  const status = field("flight-lookup-status");
  if (!status) return;
  status.textContent = message;
  if (message) status.scrollIntoView?.({ block: "nearest" }); // Save is pinned, the message is not
}

// What the last lookup filled in. After a failed lookup that is out of date, but what the User typed is not.
let filledByLookup = {};
const ROUTE = { "flight-dep-name": "From: airport", "flight-dep-code": "From: code", "flight-arr-name": "To: airport", "flight-arr-code": "To: code" };
const ROUTE_FIELDS = Object.keys(ROUTE);
const NEEDED = { "flight-lookup-date": "Travel date", ...ROUTE, "flight-dep-time": "Departure" };
const TIME_FIELDS = ["flight-dep-time", "flight-arr-time"];

export function rememberLookup(ids = [...ROUTE_FIELDS, ...TIME_FIELDS]) {
  for (const id of ids) filledByLookup[id] = field(id)?.value;
}

function clearLastLookup(ids) {
  for (const id of ids) if (field(id)?.value === filledByLookup[id]) setValue(id, "");
}

// A timezone is only known for the airport it came with. A source without one does not make us forget it.
export function rememberTimezones(form, source) {
  for (const side of ["departure", "arrival"]) {
    const airport = String(source?.[`${side}_airport_code`] || "").trim().toUpperCase();
    form.dataset[`${side}Timezone`] = source?.[`${side}_timezone`] || source?.[`${side}Timezone`] || (airport && timezoneFor(form, side, airport)) || "";
    form.dataset[`${side}TimezoneAirport`] = airport;
  }
}

export function timezoneFor(form, side, airportCode) {
  const known = form?.dataset?.[`${side}TimezoneAirport`] === String(airportCode || "").trim().toUpperCase();
  return (known && form.dataset[`${side}Timezone`]) || null;
}

export function resetFlightLookupFallback() {
  const form = field("flight-form");
  if (!form) return;
  delete form.dataset.lookupFallback;
  filledByLookup = {};
  setFlightStatus("");
}

export function applySavedRouteFallback(route, flightDate, providerMessage) {
  const form = field("flight-form");
  if (!form) return;
  form.dataset.lookupFallback = "database";
  rememberTimezones(form, route);
  setValue("flight-airline", route?.airline || field("flight-airline")?.value || "");
  setValue("flight-lookup-date", flightDate);
  setValue("flight-dep-name", route?.departure_airport_name || "");
  setValue("flight-dep-code", route?.departure_airport_code || "");
  setValue("flight-arr-name", route?.arrival_airport_name || "");
  setValue("flight-arr-code", route?.arrival_airport_code || "");
  clearLastLookup(TIME_FIELDS);
  rememberLookup(ROUTE_FIELDS);
  setFlightStatus(`⚠ ${providerMessage} Using the most recent saved route instead. Check the departure time, or enter it.`);
}

export function applyManualRouteFallback(flightDate, providerMessage) {
  const form = field("flight-form");
  if (!form) return;
  form.dataset.lookupFallback = "manual";
  setValue("flight-lookup-date", flightDate);
  clearLastLookup([...ROUTE_FIELDS, ...TIME_FIELDS]);
  setFlightStatus(`⚠ ${providerMessage} Enter route manually: both airports with their codes, and the departure time.`);
}

export function validateFlightSave() {
  const missing = (id) => !String(field(id)?.value || "").trim();
  if (field("flight-form")?.dataset?.lookupFallback && ["flight-lookup-date", ...ROUTE_FIELDS].some(missing)) {
    const empty = Object.keys(NEEDED).filter(missing).map((id) => NEEDED[id]);
    setFlightStatus(`⚠ Complete route, travel date and departure time before saving. Still empty: ${empty.join(", ")}.`);
    return false;
  }
  if (missing("flight-dep-time")) {
    setFlightStatus("⚠ Enter the departure date and time before saving.");
    return false;
  }
  return true;
}
