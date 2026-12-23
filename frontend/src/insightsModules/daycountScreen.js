import { buildCountryColorMap, getPassengerFlights, startOfUtcDay } from "./daycountData.js";
import { renderCalendarView } from "./daycountCalendar.js";
import { renderCountryList } from "./daycountList.js";
import { bindYears, renderYears } from "./yearButtons.js";
import { esc } from "../html.js";
import { byUse, passengerChip } from "../people.js";

function getPassengers(trips) {
  const names = new Set();
  for (const trip of Array.isArray(trips) ? trips : []) {
    for (const record of [...(trip?.records || []), ...(trip?.trains || [])]) for (const name of Array.isArray(record?.paxNames) ? record.paxNames : []) if (String(name || "").trim()) names.add(String(name).trim());
    for (const hotel of Array.isArray(trip?.hotels) ? trip.hotels : []) for (const name of Array.isArray(hotel?.paxNames) ? hotel.paxNames : []) if (String(name || "").trim()) names.add(String(name).trim());
  }
  return Array.from(names).sort(byUse);
}
function formatUtcDayKey(date) { return startOfUtcDay(date).toISOString().slice(0, 10); }

// THE RULE of a Country Day, as in GLOSSARY.md: a day counts for the country where the Passenger ends it, and a
// night on the way for the country they left. Only years with a departure are listed, each of them whole.
export function buildDailyCountryMap(trips, passenger) {
  const legs = getPassengerFlights(trips, passenger);
  if (!legs.length) return {};
  // From each of these days on they end the day in that country, until the next one; the last entry of a day decides.
  const moves = legs.flatMap(({ date, arrivalDate, departureCountry, arrivalCountry }) => [...(arrivalDate > date ? [[date, departureCountry]] : []), [arrivalDate, arrivalCountry]]);
  const out = {};
  for (const year of [...new Set(legs.map(({ date }) => date.getUTCFullYear()))].sort((a, b) => a - b)) {
    out[year] = {};
    let [country, next] = [legs[0].departureCountry, 0];
    const yearEnd = Date.UTC(year + 1, 0, 1);
    for (let day = Date.UTC(year, 0, 1); day < yearEnd; day += 86400000) {
      while (next < moves.length && moves[next][0] <= day) country = moves[next++][1];
      out[year][formatUtcDayKey(new Date(day))] = country;
    }
  }
  return out;
}

// { year: { country: [days in January, ...] } }, counted from the daily map.
export function buildMonthSummary(trips, passenger) {
  const out = {};
  for (const [year, byDay] of Object.entries(buildDailyCountryMap(trips, passenger))) {
    out[year] = {};
    for (const [day, country] of Object.entries(byDay)) {
      out[year][country] ||= new Array(12).fill(0);
      out[year][country][Number(day.slice(5, 7)) - 1] += 1;
    }
  }
  return out;
}

function emptyMessage(passengers, passenger) {
  if (!passengers.length) return "Add a flight or train with a passenger on the Trips tab to see days by country.";
  return passenger ? `${passenger} has no flights or trains yet. Add one on the Trips tab to count days.` : "Choose a passenger to see their days in each country.";
}

export function renderDaycountView({ trips, daycountState: state, els }) {
  const toggle = document.getElementById("daycount-view-toggle");
  const passengers = getPassengers(trips);
  if (!passengers.includes(state.passenger)) state.passenger = "";
  els["daycount-passenger"].innerHTML = `<option value="">Select passenger</option>${passengers.map((name) => `<option value="${esc(name)}"${name === state.passenger ? " selected" : ""}>${esc(name)}</option>`).join("")}`;
  const summary = buildMonthSummary(trips, state.passenger);
  const years = Object.keys(summary).map(Number);
  if (years.length && !years.includes(state.year)) state.year = Math.max(...years);
  renderYears(els["daycount-year-list"], years, state.year);
  els["daycount-empty"].textContent = emptyMessage(passengers, state.passenger);
  els["daycount-empty"].classList.toggle("hidden", years.length > 0);
  toggle?.classList.toggle("hidden", !years.length);
  if (!years.length) { els["daycount-results"].innerHTML = ""; return; }
  const calendar = state.viewMode === "calendar";
  if (toggle) toggle.textContent = calendar ? "List view" : "Calendar view";
  const note = calendar ? "A split colour is a travel day." : "A full bar is 183 days, half a year.";
  const view = calendar
    ? renderCalendarView(state.year, buildDailyCountryMap(trips, state.passenger)[state.year], buildCountryColorMap(trips, state.passenger))
    : renderCountryList(summary[state.year]);
  els["daycount-results"].innerHTML = `<p class="daycount-who">${passengerChip(state.passenger)} ${note}</p>${view}`;
}

export function createDaycountScreen() {
  const els = Object.fromEntries(["daycount-passenger", "daycount-year-list", "daycount-results", "daycount-empty"].map((id) => [id, document.getElementById(id)]));
  const start = () => ({ passenger: "", year: new Date().getFullYear(), viewMode: "list" });
  let trips = [];
  let state = start();
  const show = (change) => { Object.assign(state, change); renderDaycountView({ trips, daycountState: state, els }); };
  els["daycount-passenger"].addEventListener("change", () => show({ passenger: els["daycount-passenger"].value }));
  bindYears(els["daycount-year-list"], (year) => show({ year }));
  document.getElementById("daycount-view-toggle").addEventListener("click", () => show({ viewMode: state.viewMode === "calendar" ? "list" : "calendar" }));
  return { render(next) { trips = next; show(); }, reset() { state = start(); } };
}
