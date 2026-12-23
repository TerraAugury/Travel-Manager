import { esc } from "../html.js";
import { MONTHS } from "./daycountCalendar.js";

const HALF_YEAR_DAYS = 183;

function countrySection({ country, months, total }) {
  const over = total > HALF_YEAR_DAYS;
  const width = Math.min(100, Math.round((total / HALF_YEAR_DAYS) * 100));
  const heads = MONTHS.map((name) => `<th scope="col" aria-label="${name}">${name[0]}<span>${name.slice(1, 3)}</span></th>`).join("");
  const days = months.map((count) => (count ? `<td>${count}</td>` : '<td aria-label="0"></td>')).join("");
  return `<article class="daycount-country">
    <div class="daycount-country-header"><h3 class="daycount-country-name">${esc(country)}</h3>
    <p class="daycount-country-total${over ? " over" : ""}">${total} of ${HALF_YEAR_DAYS} days${over ? `, ${total - HALF_YEAR_DAYS} over` : ""}</p></div>
    <div class="daycount-bar${over ? " over" : ""}" aria-hidden="true"><span style="width:${width}%"></span></div>
    <table class="daycount-months" aria-label="${esc(country)}, days per month"><tr>${heads}</tr><tr>${days}</tr></table>
  </article>`;
}

// byCountry: { country: [days in January, ...] }, from buildMonthSummary.
export function renderCountryList(byCountry) {
  return Object.entries(byCountry)
    .map(([country, months]) => ({ country, months, total: months.reduce((sum, days) => sum + days, 0) }))
    .sort((a, b) => b.total - a.total || a.country.localeCompare(b.country))
    .map(countrySection).join("");
}
