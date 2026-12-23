import { todayDay } from "../flight.js";
import { esc } from "../html.js";
import { countryFlag } from "./countryFlags.js";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_MS = 86400000;
const DATE = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function pad2(value) {
  return String(value).padStart(2, "0");
}

function dayKey(year, monthIndex, day) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function daysInUtcMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

function mondayOffset(year, monthIndex) {
  const jsWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  return (jsWeekday + 6) % 7;
}

function previousDayKey(year, monthIndex, day) {
  const date = new Date(Date.UTC(year, monthIndex, day) - DAY_MS);
  return dayKey(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function buildLegend(dailyMap, colorMap) {
  const countriesInYear = new Set(Object.values(dailyMap || {}).filter(Boolean));
  const mapped = Object.entries(colorMap).filter(([country]) => countriesInYear.has(country));
  if (!mapped.length) return "";
  const items = mapped.map(([country, index]) =>
    `<li class="daycount-cal-legend-item"><span class="daycount-cal-legend-dot" style="background:var(--country-palette-${index})"></span><span class="daycount-cal-legend-name">${esc(country)}</span><span aria-hidden="true">${esc(countryFlag(country))}</span></li>`).join("");
  return `<ul class="daycount-cal-legend" aria-label="Countries">${items}</ul>`;
}

function renderWeekdayRow() {
  return WEEKDAYS.map((label) => `<div class="daycount-cal-dow">${esc(label)}</div>`).join("");
}

function renderPaddingCells(count) {
  let html = "";
  for (let index = 0; index < count; index += 1) html += '<div class="daycount-cal-empty" aria-hidden="true"></div>';
  return html;
}

function renderDayCell(year, monthIndex, day, dailyMap, colorMap, todayKey) {
  const key = dayKey(year, monthIndex, day);
  const country = String(dailyMap?.[key] || "").trim();
  const previousCountry = String(dailyMap?.[previousDayKey(year, monthIndex, day)] || "").trim();
  const currentColorIndex = Number(colorMap?.[country] || 0);
  const previousColorIndex = Number(colorMap?.[previousCountry] || 0);
  const split = country && previousCountry && country !== previousCountry && previousColorIndex > 0;
  const hasData = currentColorIndex > 0;
  const classes = `daycount-cal-day${hasData ? " has-data" : ""}${split ? " split" : ""}${key === todayKey ? " today" : ""}`;
  const style = hasData
    ? ` style="--day-color-a:var(--country-palette-${split ? previousColorIndex : currentColorIndex});--day-color-b:var(--country-palette-${currentColorIndex});"`
    : "";
  const flag = hasData ? `<span class="daycount-cal-flag">${esc(countryFlag(country))}</span>` : "";
  const label = `${DATE.format(new Date(`${key}T00:00:00Z`))}${country ? `: ${country}` : ""}${split ? `, from ${previousCountry}` : ""}`;
  return `<div class="${classes}"${style} role="img" aria-label="${esc(label)}"${key === todayKey ? ' aria-current="date"' : ""}><span class="daycount-cal-num">${day}</span>${flag}</div>`;
}

function renderMonth(year, monthIndex, dailyMap, colorMap, todayKey) {
  let cells = renderPaddingCells(mondayOffset(year, monthIndex));
  for (let day = 1; day <= daysInUtcMonth(year, monthIndex); day += 1) {
    cells += renderDayCell(year, monthIndex, day, dailyMap, colorMap, todayKey);
  }
  return `<section class="daycount-cal-month"><h3 class="daycount-cal-month-header">${MONTHS[monthIndex]}</h3><div class="daycount-cal-grid" aria-hidden="true">${renderWeekdayRow()}</div><div class="daycount-cal-grid">${cells}</div></section>`;
}

// colorMap: { country: palette index }, from buildCountryColorMap.
export function renderCalendarView(year, dailyMap, colorMap) {
  const safeYear = Number.parseInt(String(year), 10);
  if (!Number.isFinite(safeYear)) return '<div class="daycount-calendar"></div>';
  const safeMap = dailyMap || {};
  const todayKey = todayDay();
  const legend = buildLegend(safeMap, colorMap);
  let monthsHtml = "";
  for (let monthIndex = 0; monthIndex < 12; monthIndex += 1) {
    monthsHtml += renderMonth(safeYear, monthIndex, safeMap, colorMap, todayKey);
  }
  return `${legend}<div class="daycount-calendar">${monthsHtml}</div>`;
}
