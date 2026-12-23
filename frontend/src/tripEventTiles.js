import { confirmAction, confirmDelete } from "./confirmDialog.js";
import { isoDay, toFlight, todayDay } from "./flight.js";
import { boardingPass, flightSummary } from "./flightCards.js";
import { esc, eventElement } from "./html.js";
import { boardingPasses } from "./passes.js";
import { toTrain } from "./train.js";
import { isFor } from "./tripFilter.js";
import { copyButton, copyClicked, count, countLegs, daySection, drawRows, MORE } from "./rows.js";

const NO_DAY = "No departure date"; // sorts after every ISO day
const SHORT_DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const BED = '<span class="hotel-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 19V5M3 16h18M21 19v-5a3 3 0 0 0-3-3h-7v5M7 12.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z"/></svg></span>';
const PAYMENT = { prepaid: "already paid", pay_at_hotel: "pay at hotel" };

function shortDate(value) {
  const day = isoDay(value);
  return Date.parse(day) ? SHORT_DAY.format(new Date(`${day}T12:00:00Z`)) : "No date";
}

function hotelRow(hotel) {
  const { id, hotel_name: name, confirmation_id: confirmation, check_in_date: from, check_out_date: to } = hotel;
  const nights = Math.round((Date.parse(isoDay(to)) - Date.parse(isoDay(from))) / 86400000);
  const facts = [hotel.pax_count ? count(hotel.pax_count, "guest") : "", PAYMENT[hotel.payment_type] || ""].filter(Boolean).join(", ");
  const which = `<span class="visually-hidden"> ${esc(name)}</span>`;
  const past = isoDay(to) && isoDay(to) < todayDay();
  return `<details class="row hotel-row${past ? " past" : ""}" data-row="hotel ${esc(id)}"><summary>
${BED}<span class="hotel-text"><strong class="hotel-name">${esc(name || "Hotel")}</strong>
<span class="hotel-stay">${esc(shortDate(from))} to ${esc(shortDate(to))}${nights > 0 ? `, ${count(nights, "night")}` : ""}</span>
<span class="hotel-facts">${esc(facts)}${past ? '<span class="visually-hidden"> Past</span>' : ""}</span></span>${MORE}</summary>
<div class="row-details">${confirmation ? `<p>Confirmation number <strong>${esc(confirmation)}</strong></p>${copyButton(confirmation, "Copy confirmation number")}` : ""}
<div class="row-actions"><button type="button" class="btn btn-ghost btn-xs" data-edit-hotel="${esc(id)}">Edit hotel${which}</button><button type="button" class="btn btn-ghost btn-xs row-delete" data-del-hotel="${esc(id)}">Delete hotel${which}</button></div></div></details>`;
}

// [day, rows] in order. A pass stands on the day of its first flight, a hotel on its check-in day.
function buildDays(passes, hotels) {
  const days = new Map();
  const add = (day, row) => days.set(day, (days.get(day) || "") + row);
  for (const pass of passes) add(pass.legs[0].day || NO_DAY, boardingPass(pass));
  for (const hotel of hotels || []) if (isoDay(hotel?.check_in_date)) add(isoDay(hotel.check_in_date), hotelRow(hotel));
  return [...days].sort(([a], [b]) => a.localeCompare(b));
}

// With a Passenger chosen: what may be theirs too, as nobody said whose it is.
function notShown(passes, hotels) {
  const legs = passes.filter(({ passengers }) => !passengers.length).map((pass) => pass.legs[0]);
  const stays = hotels.filter((hotel) => !hotel.passenger_names?.length).length;
  const parts = [countLegs(legs), stays && count(stays, "hotel")].filter(Boolean);
  return parts.length ? `<p class="hint">Not shown: ${parts.join(", ")} without passengers.</p>` : "";
}

// passenger: whose passes and hotels to list, "" for everyone's. A pass is shown whole, with all who are on it.
export function renderTripEvents({ flights, trains, hotels, passenger = "" }, actions = {}, options = {}) {
  const list = document.getElementById("trip-events-list");
  if (!list) return;
  const confirmFn = options.confirmAction || confirmAction;
  const saved = [...(flights || []).map((row) => toFlight(row)), ...(trains || []).map((row) => toTrain(row))];
  const passes = boardingPasses(saved);
  const days = buildDays(passes.filter((pass) => isFor(passenger, pass.passengers)), (hotels || []).filter((hotel) => isFor(passenger, hotel.passenger_names)));
  drawRows(list, days.map(([day, rows]) => daySection(day, rows)).join("") + (passenger ? notShown(passes, hotels) : "")
    || '<div class="tiles-empty">No flights, trains or hotels yet. Add the first one above.</div>');
  list.onclick = async (event) => {
    const target = eventElement(event);
    if (copyClicked(target)) return;
    const id = (name, key) => target?.closest(`[data-${name}]`)?.dataset[key];
    const editFlight = id("edit-flight", "editFlight");
    const editTrain = id("edit-train", "editTrain");
    const delTrain = id("del-train", "delTrain");
    const editHotel = id("edit-hotel", "editHotel");
    const delFlight = id("del-flight", "delFlight");
    const delHotel = id("del-hotel", "delHotel");
    if (editFlight) return actions.onEditFlight?.(editFlight);
    if (editTrain) return actions.onEditTrain?.(editTrain);
    if (editHotel) return actions.onEditHotel?.(editHotel);
    if (delFlight) {
      const flight = saved.find((row) => row.id === delFlight);
      if (await confirmDelete("flight", flight.flightNumber, flightSummary(flight), confirmFn)) await actions.onDeleteFlight?.(delFlight);
    } else if (delTrain) {
      const train = saved.find((row) => row.id === delTrain);
      if (await confirmDelete("train", train.flightNumber, flightSummary(train), confirmFn)) await actions.onDeleteTrain?.(delTrain);
    } else if (delHotel) {
      const hotel = hotels.find((row) => row.id === delHotel);
      const stay = `${shortDate(hotel.check_in_date)} to ${shortDate(hotel.check_out_date)}.`;
      if (await confirmDelete("hotel", hotel.hotel_name, stay, confirmFn)) await actions.onDeleteHotel?.(delHotel);
    }
  };
}
