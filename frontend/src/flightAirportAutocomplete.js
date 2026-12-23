import { airportCoords } from "./insightsModules/airportCoords.js";
import { ensureDatalist, esc } from "./html.js";

const AIRPORTS = Object.entries(airportCoords || {}).map(([code, entry]) => ({
  code,
  name: String(entry?.name || "").trim(),
  city: String(entry?.city || "").trim()
})).filter((airport) => airport.code && airport.name);

function searchAirports(query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  return AIRPORTS.filter((airport) => airport.code.toLowerCase().includes(q) || airport.name.toLowerCase().includes(q) || airport.city.toLowerCase().includes(q)).slice(0, 8);
}

function label(airport) {
  return `${airport.code} - ${airport.name}${airport.city ? ` - ${airport.city}` : ""}`;
}

function bindPair(nameId, codeId, prefix) {
  const nameInput = document.getElementById(nameId);
  const codeInput = document.getElementById(codeId);
  if (!nameInput || !codeInput || nameInput.dataset.airportBound === "1") return;
  const nameList = ensureDatalist(`${prefix}-airport-name-list`);
  const codeList = ensureDatalist(`${prefix}-airport-code-list`);
  nameInput.dataset.airportBound = "1";
  nameInput.setAttribute("list", nameList.id);
  codeInput.setAttribute("list", codeList.id);
  const syncName = () => {
    const matches = searchAirports(nameInput.value);
    nameList.innerHTML = matches.map((airport) => `<option value="${esc(label(airport))}"></option>`).join("");
    const picked = matches.find((airport) => label(airport).toLowerCase() === String(nameInput.value || "").trim().toLowerCase());
    if (!picked) return;
    nameInput.value = picked.name;
    codeInput.value = picked.code;
  };
  const syncCode = () => {
    const matches = searchAirports(codeInput.value);
    codeList.innerHTML = matches.map((airport) => `<option value="${esc(airport.code)}" label="${esc(`${airport.name}${airport.city ? ` - ${airport.city}` : ""}`)}"></option>`).join("");
    const picked = AIRPORTS.find((airport) => airport.code.toLowerCase() === String(codeInput.value || "").trim().toLowerCase());
    if (!picked) return;
    codeInput.value = picked.code;
    nameInput.value = picked.name;
  };
  nameInput.addEventListener("input", syncName);
  nameInput.addEventListener("change", syncName);
  codeInput.addEventListener("input", syncCode);
  codeInput.addEventListener("change", syncCode);
}

export function bindFlightAirportAutocomplete() {
  bindPair("flight-dep-name", "flight-dep-code", "dep");
  bindPair("flight-arr-name", "flight-arr-code", "arr");
}
