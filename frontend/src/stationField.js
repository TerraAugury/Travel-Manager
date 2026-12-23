// A station in the train form: typed, and best picked from the stations that the search offers below the field.
// Buttons, not a <datalist>: that hides "Zürich HB" from someone who typed "Zurich".
// Only a picked one has a location and a timezone; for a typed one the User chooses the country.
import { countryName } from "./countries.js";
import { esc, eventElement } from "./html.js";

const TYPING_MS = 300;
const SHORTEST = 2;

const plain = (text) => String(text || "").trim().toLowerCase();
const option = (station, i) => `<button type="button" class="station-option" data-station="${i}">${esc(station.name)} <span class="hint">${esc(station.country ? countryName(station.country) : "")}</span></button>`;

// find(text): the stations with such a name. onUnavailable(error): they cannot be searched now.
export function createStationField(id, { find, onUnavailable }) {
  const part = (suffix = "") => document.getElementById(`train-${id}${suffix}`);
  let picked = null;
  let offered = [];
  let timer = null;
  let asked = 0;

  function set(station) {
    clearTimeout(timer);
    asked += 1; // an answer on its way is out of date
    offered = [];
    part("-list").innerHTML = "";
    picked = typeof station?.latitude === "number" ? station : null;
    part().value = station?.name || "";
    part("-country").value = station?.country || "";
    show();
  }
  function show() {
    part("-country-field").classList.toggle("hidden", Boolean(picked?.country) || !plain(part().value));
  }
  // Typed in full instead of picked, and only one station has exactly that name.
  function takeTyped() {
    const same = picked ? [] : offered.filter((other) => plain(other.name) === plain(part().value));
    if (same.length === 1) set(same[0]);
  }
  async function offer(text) {
    const request = (asked += 1);
    try {
      const stations = await find(text);
      if (request !== asked) return;
      offered = stations;
      part("-list").innerHTML = offered.map(option).join("") || '<p class="hint">No station found with this name.</p>';
      if (document.activeElement !== part()) takeTyped(); // they have gone on already
    } catch (error) {
      if (request === asked) onUnavailable(error);
    }
  }
  function typed() {
    const text = plain(part().value);
    if (picked && plain(picked.name) === text) return;
    if (picked) part("-country").value = "";
    picked = null;
    show();
    clearTimeout(timer);
    asked += 1; // an answer for the text before
    if (text.length < SHORTEST) part("-list").innerHTML = "";
    else timer = setTimeout(() => void offer(part().value.trim()), TYPING_MS);
  }

  return {
    bind() {
      part()?.addEventListener("input", typed);
      part()?.addEventListener("change", takeTyped);
      part("-list")?.addEventListener("click", (event) => {
        const station = offered[eventElement(event)?.closest("[data-station]")?.getAttribute("data-station")];
        if (!station) return;
        set(station);
        part().closest("[role=dialog]")?.focus({ preventScroll: true }); // the button that had it is gone
      });
    },
    set,
    picked: () => picked,
    // { name, country, latitude, longitude, timezone }, with nulls for what is not known.
    read: () => ({
      ...(picked || { name: part().value.trim(), latitude: null, longitude: null, timezone: null }),
      country: picked?.country || part("-country").value || null
    })
  };
}
