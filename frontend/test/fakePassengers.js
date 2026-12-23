// The Passenger names of the flight, train and hotel forms on the fake page: reads the checkboxes they draw.
import { el, settle } from "./fakeApp.js";

const checkboxes = { flight: [], train: [], hotel: [] };
const parse = (html) => [...html.matchAll(/<input type="checkbox" value="([^"]*)"( checked)?/g)].map(([, value, on]) => ({ value, checked: Boolean(on) }));

for (const form of Object.keys(checkboxes)) {
  const list = el(`${form}-passenger-list`);
  Object.defineProperty(list, "innerHTML", { set(html) { checkboxes[form] = parse(html); } });
  list.insertAdjacentHTML = (_, html) => checkboxes[form].push(...parse(html));
  list.querySelectorAll = () => checkboxes[form];
  const overlay = el(`${form}-overlay`);
  const fields = overlay.querySelectorAll;
  overlay.querySelectorAll = (selector) => [...fields(selector), el(`${form}-passenger-new`),
    ...checkboxes[form].filter((box) => box.checked || !selector.includes("input:checked"))];
  el(`${form}-form`).reset = () => { el(`${form}-form`).dispatch("reset"); el(`${form}-passenger-new`).value = ""; };
}

// { Alice: true, Bob: false } in the order shown.
export const shown = (form) => Object.fromEntries(checkboxes[form].map(({ value, checked }) => [value, checked]));
export function tap(form, name) {
  const box = checkboxes[form].find(({ value }) => value === name);
  box.checked = !box.checked;
}
export function type(form, text) { el(`${form}-passenger-new`).value = text; }
// Returns whether the browser would go on to submit the form.
export function pressEnter(form) {
  let submits = true;
  for (const fn of el(`${form}-passenger-new`).listeners.keydown || []) fn({ key: "Enter", preventDefault() { submits = false; } });
  return submits;
}

// The bodies sent to the server, newest last.
export const sent = [];
const send = globalThis.fetch;
globalThis.fetch = (url, options) => {
  if (options?.body) sent.push(JSON.parse(options.body));
  return send(url, options);
};
export async function save(form) { el(`${form}-form`).dispatch("submit"); await settle(); return sent.at(-1); }
