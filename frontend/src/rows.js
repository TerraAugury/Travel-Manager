// What the flight and hotel rows share: days, redraws, and the Copy button.
import { todayDay } from "./flight.js";
import { esc } from "./html.js";

const DAY_FMT = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const COPIED_MS = 2000;

export const MORE = '<span class="row-more" aria-hidden="true">⋯</span>';

export const count = (number, noun) => `${number} ${noun}${number === 1 ? "" : "s"}`;

// "3 flights, 2 trains", without the kind there is none of.
export function countLegs(legs) {
  const trains = legs.filter(({ kind }) => kind === "train").length;
  return [[legs.length - trains, "flight"], [trains, "train"]].filter(([number]) => number).map(([number, noun]) => count(number, noun)).join(", ");
}

export function dayLabel(day) {
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? day : DAY_FMT.format(date).replace(",", "");
}

export function daySection(day, rows) {
  const name = { [todayDay()]: "Today, ", [todayDay(1)]: "Tomorrow, " }[day] || "";
  return `<section class="day"><h3 class="day-head">${name}${esc(dayLabel(day))}</h3>${rows}</section>`;
}

// Finds the control that has the focus again after a redraw: by its id, or by its place in its row.
function rememberFocus(list) {
  const focused = globalThis.document?.activeElement;
  if (!focused || !list.contains?.(focused)) return () => {};
  if (focused.id) return () => document.getElementById(focused.id)?.focus({ preventScroll: true });
  const controls = (row) => [...row.querySelectorAll("summary, button")];
  const row = focused.closest("[data-row]");
  if (!row) return () => {};
  const [name, place] = [row.dataset.row, controls(row).indexOf(focused)];
  return () => {
    const same = [...list.querySelectorAll("details")].find((other) => other.dataset.row === name);
    if (same) controls(same)[place]?.focus({ preventScroll: true });
  };
}

// Redraws a list; the rows that were open stay open, and the focus stays where it was.
export function drawRows(list, html) {
  const restoreFocus = rememberFocus(list);
  const open = [...list.querySelectorAll("details[open]")].map((row) => row.dataset.row);
  list.innerHTML = html;
  for (const row of open.length ? list.querySelectorAll("details") : []) row.open = open.includes(row.dataset.row);
  restoreFocus();
}

export function copyButton(value, label, before = "") {
  return `<button type="button" class="btn btn-ghost btn-xs" data-copy="${esc(value)}">${before}<span data-copy-label="${esc(label)}" aria-live="polite">${esc(label)}</span></button>`;
}

// True when the click was on a Copy button.
export function copyClicked(target) {
  const button = target?.closest("[data-copy]");
  if (!button) return false;
  const label = button.querySelector("[data-copy-label]");
  const say = (text) => {
    label.textContent = text;
    setTimeout(() => { label.textContent = label.dataset.copyLabel; }, COPIED_MS);
  };
  // Without HTTPS there is no clipboard at all.
  Promise.resolve(navigator.clipboard?.writeText(button.dataset.copy).then(() => true)).then((done) => say(done ? "Copied" : "Could not copy"), () => say("Could not copy"));
  return true;
}
