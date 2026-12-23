// The flight, train and hotel dialogs. bootstrap() adds them before anything looks for their fields.
import { trainDialog, trainSources } from "./trainDialog.js";

const side = (id, title, time, required) => `<fieldset><legend>${title}</legend>
        <div class="airport-row">
          <div class="field"><label for="flight-${id}-name">Airport</label><input id="flight-${id}-name" type="text" maxlength="180"/></div>
          <div class="field"><label for="flight-${id}-code">Code</label><input id="flight-${id}-code" class="upper" type="text" maxlength="8"/></div>
        </div>
        <div class="field"><label for="flight-${id}-time">${time}</label><input id="flight-${id}-time" type="datetime-local"${required}/></div>
      </fieldset>`;

// passengerPicker.js fills the list.
const passengers = (form) => `<fieldset><legend>Passengers</legend>
        <div id="${form}-passenger-list" class="choices"></div>
        <div class="field"><label for="${form}-passenger-new">Add someone new</label><div class="field-action"><input id="${form}-passenger-new" type="text" autocomplete="off" autocapitalize="words" enterkeyhint="done"/><button type="button" id="${form}-passenger-add-btn" class="btn btn-secondary">Add</button></div></div>
      </fieldset>`;

const DIALOGS = `<div id="flight-overlay" class="overlay hidden" aria-hidden="true">
  <div class="overlay-backdrop"></div>
  <section class="overlay-card" role="dialog" aria-modal="true" aria-labelledby="flight-overlay-title" tabindex="-1">
    <button type="button" id="close-flight-overlay" class="overlay-close-btn" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <div id="flight-overlay-title" class="card-title">Add flight</div>
    <form id="flight-form" class="form-stack">
      <div class="lookup-row">
        <div class="field"><label for="flight-number">Flight number</label><input id="flight-number" class="upper" type="text" required autocomplete="off"/></div>
        <div class="field"><label for="flight-lookup-date">Travel date</label><input id="flight-lookup-date" type="date"/></div>
        <button type="button" id="flight-lookup-btn" class="btn btn-secondary">Lookup</button>
      </div>
      <div id="flight-lookup-status" class="form-status" role="status"></div>
      <div class="route">${side("dep", "From", "Departure", " required")}${side("arr", "To", "Arrival (optional)", "")}</div>
      <div class="field-group">
        <div class="field"><label for="flight-airline">Airline</label><input id="flight-airline" type="text" maxlength="120"/></div>
        <div class="field"><label for="flight-pnr">Booking code (PNR)</label><input id="flight-pnr" class="upper" type="text" maxlength="24"/></div>
      </div>
      ${passengers("flight")}
      <div class="overlay-actions">
        <button type="button" class="btn btn-ghost" id="cancel-flight-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Save flight</button>
      </div>
    </form>
  </section>
</div>
${trainDialog(passengers("train"))}
<div id="hotel-overlay" class="overlay hidden" aria-hidden="true">
  <div class="overlay-backdrop"></div>
  <section class="overlay-card" role="dialog" aria-modal="true" aria-labelledby="hotel-overlay-title" tabindex="-1">
    <button type="button" id="close-hotel-overlay" class="overlay-close-btn" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <div id="hotel-overlay-title" class="card-title">Add hotel</div>
    <form id="hotel-form" class="form-stack">
      <div class="field"><label for="hotel-name">Hotel name</label><input id="hotel-name" type="text" required/></div>
      <div class="stay-row">
        <div class="field"><label for="hotel-checkin">Check-in</label><input id="hotel-checkin" type="date" required/></div>
        <div class="field"><label for="hotel-checkout">Check-out</label><input id="hotel-checkout" type="date" required/></div>
      </div>
      <div class="field-group">
        <div class="field"><label for="hotel-pax">Guests</label><input id="hotel-pax" type="number" min="1" value="1" required/></div>
        <div class="field"><label for="hotel-payment">Payment</label><select id="hotel-payment"><option value="prepaid">Already paid</option><option value="pay_at_hotel">Pay at hotel</option></select></div>
      </div>
      <div class="field"><label for="hotel-confirmation">Confirmation number</label><input id="hotel-confirmation" type="text" maxlength="64"/></div>
      ${passengers("hotel")}
      <div class="overlay-actions">
        <button type="button" class="btn btn-ghost" id="cancel-hotel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">Save hotel</button>
      </div>
    </form>
  </section>
</div>`;

export function addFormDialogs() {
  document.body.insertAdjacentHTML("beforeend", DIALOGS);
  const sources = document.getElementById("train-sources"); // in Settings
  if (sources) sources.innerHTML = `Trains. ${trainSources}.`;
}
