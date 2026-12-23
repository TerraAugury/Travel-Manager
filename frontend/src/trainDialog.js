// The markup of the train dialog. What it shows depends on data-mode of its form, see trainForm.js.
import { countryCodes, countryName } from "./countries.js";
import { esc } from "./html.js";

const station = (side, title) => `<div class="station">
          <div class="field"><label for="train-${side}">${title}</label><input id="train-${side}" type="text" maxlength="180" autocomplete="off"/><div id="train-${side}-list" class="station-options" aria-live="polite"></div></div>
          <div id="train-${side}-country-field" class="field only-typed"><label for="train-${side}-country">Country of this station</label><select id="train-${side}-country">${countryOptions()}</select></div>
        </div>`;

let options = "";
export function countryOptions() {
  options ||= `<option value="">Choose</option>${countryCodes().map((code) => `<option value="${code}">${esc(countryName(code))}</option>`).join("")}`;
  return options;
}

export const trainSources = 'Timetable: <a href="https://transitous.org/sources/" target="_blank" rel="noopener">Transitous</a>, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

// passengers: the Passenger fields, the same as in the other forms.
export const trainDialog = (passengers) => `<div id="train-overlay" class="overlay hidden" aria-hidden="true">
  <div class="overlay-backdrop"></div>
  <section class="overlay-card" role="dialog" aria-modal="true" aria-labelledby="train-overlay-title" tabindex="-1">
    <button type="button" id="close-train-overlay" class="overlay-close-btn" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <div id="train-overlay-title" class="card-title">Add train</div>
    <form id="train-form" class="form-stack" data-mode="search">
      <div class="not-picked form-stack">
        <div class="route">${station("from", "From")}${station("to", "To")}</div>
        <div class="stay-row">
          <div class="field"><label for="train-date">Date</label><input id="train-date" type="date"/></div>
          <div class="field only-search"><label for="train-after">Leaving after</label><input id="train-after" type="time" value="08:00"/></div>
          <div class="field only-manual"><label for="train-time">Departure</label><input id="train-time" type="time"/></div>
        </div>
      </div>
      <button type="button" id="train-search-btn" class="btn btn-secondary only-search">Find trains</button>
      <div id="train-status" class="form-status" role="status"></div>
      <div id="train-results" class="train-results only-search"></div>
      <div id="train-picked" class="only-picked"></div>
      <div class="only-manual form-stack">
        <div class="field-group">
          <div class="field"><label for="train-number">Train number</label><input id="train-number" type="text" maxlength="40" autocomplete="off" placeholder="ICE 585"/></div>
          <div class="field"><label for="train-operator">Operator (optional)</label><input id="train-operator" type="text" maxlength="120"/></div>
        </div>
        <div class="field"><label for="train-arrival">Arrival (optional)</label><input id="train-arrival" type="datetime-local"/></div>
      </div>
      <p class="hint only-found">${trainSources}</p>
      <div class="btn-row"><button type="button" id="train-manual-btn" class="btn btn-text only-search">Enter it by hand</button><button type="button" id="train-again-btn" class="btn btn-text only-again">Search for trains</button></div>
      <div class="field"><label for="train-booking">Booking reference (optional)</label><input id="train-booking" type="text" maxlength="40"/></div>
      ${passengers}
      <div class="overlay-actions">
        <button type="button" class="btn btn-ghost" id="cancel-train-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Save train</button>
      </div>
    </form>
  </section>
</div>`;
