// The years of Days and Map: one scrolling line, newest first, with the selected year in view.
import { eventElement } from "../html.js";

function centreSelected(list) {
  const button = list.querySelector('[aria-pressed="true"]');
  if (button) list.scrollLeft = button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2;
  return button;
}

export function bindYears(list, choose) {
  list.addEventListener("click", (event) => {
    const year = eventElement(event)?.closest("[data-year]")?.getAttribute("data-year");
    if (year) choose(Number(year));
  });
  // A hidden list cannot scroll: do it when its screen opens.
  new ResizeObserver(() => centreSelected(list)).observe(list);
}

export function renderYears(list, years, selected) {
  const hadFocus = list.contains(document.activeElement);
  list.innerHTML = [...years].sort((a, b) => b - a)
    .map((year) => `<button type="button" class="chip-button" data-year="${year}" aria-pressed="${year === selected}">${year}</button>`).join("");
  const button = centreSelected(list);
  if (hadFocus) button?.focus({ preventScroll: true });
}
