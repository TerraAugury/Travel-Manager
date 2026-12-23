// Computes the contrast of the text/surface pairs in use from the tokens themselves.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PERSON_COLOURS } from "../src/people.js";

const css = readFileSync(new URL("../tokens.css", import.meta.url), "utf8");
const tokens = Object.fromEntries([...css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map(([, name, value]) => [name, value]));

// [red, green, blue, alpha] of a token.
function colour(name) {
  const value = tokens[name];
  assert.ok(value, `${name} is not in tokens.css`);
  const alias = /^var\((--[\w-]+)\)$/.exec(value);
  if (alias) return colour(alias[1]);
  if (/^#[0-9a-f]{6}$/i.test(value)) return [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16)).concat(1);
  return /^rgba\(([^)]+)\)$/.exec(value)[1].split(",").map(Number);
}
const over = ([r, g, b, alpha], below) => [r, g, b].map((channel, i) => channel * alpha + below[i] * (1 - alpha));
// Surfaces are listed from the bottom up: "--bg-secondary --accent-soft-15" is a blue chip on a card.
const surface = (layers) => layers.split(" ").map(colour).reduce((below, layer) => over(layer, below), [0, 0, 0]);
const linear = (rgb) => rgb.map((channel) => (channel / 255 <= 0.04045 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4));
const luminance = (rgb) => linear(rgb).reduce((sum, channel, i) => sum + channel * [0.2126, 0.7152, 0.0722][i], 0);
function contrast(text, below) {
  const [light, dark] = [over(text, below), below].map(luminance).sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const PAGE = "--bg-primary";
const CARD = "--bg-secondary";
const INNER = "--bg-tertiary"; // inputs, chips, flights inside a Connection
const HOTEL = "--bg-primary --hotel-tint";
const TAB_BAR = "--bg-secondary --bar"; // cards scroll behind it
const on = (tint, ...below) => below.map((layer) => `${layer} ${tint}`);
const COUNTRIES = Object.keys(tokens).filter((name) => name.startsWith("--country-palette-")); // calendar days
const READABLE = {
  "--text-primary": [PAGE, CARD, INNER, HOTEL, "--accent-blue", "--red-fill", "--bg-elevated", ...on("--accent-soft-15", CARD), ...COUNTRIES.flatMap((tint) => on(tint, PAGE))],
  "--text-secondary": [PAGE, CARD, INNER, HOTEL, TAB_BAR, "--bg-elevated"],
  "--text-link": [PAGE, CARD, INNER, HOTEL, ...on("--accent-soft-15", PAGE, CARD, INNER, TAB_BAR)],
  "--accent-teal": [HOTEL],
  "--color-green": [CARD, INNER],
  "--color-orange": [CARD, INNER],
  "--color-red": [PAGE, CARD, INNER, HOTEL],
  "--status-on-time": [PAGE, CARD],
  "--status-late": [PAGE, CARD],
  "--status-cancelled": [PAGE, CARD],
  "--ink-on-light": ["--color-orange", "--text-primary"],
  "--ink-on-light-muted": ["--text-primary"]
};
const PEOPLE = Object.keys(tokens).filter((name) => name.startsWith("--person-"));
for (const [text, surfaces] of Object.entries(READABLE)) {
  test(`${text} is readable on every surface it is used on`, () => {
    for (const layers of surfaces) {
      const ratio = contrast(colour(text), surface(layers));
      assert.ok(ratio >= 4.5, `${text} on ${layers}: ${ratio.toFixed(2)}`);
    }
  });
}

test("each Passenger's colour is readable as text and on its own chip", () => {
  const tint = Number(/\.passenger-chip \{[^}]*\) (\d+)%, transparent/.exec(readFileSync(new URL("../tripTiles.css", import.meta.url), "utf8"))[1]) / 100;
  for (const person of [...PEOPLE, "--text-secondary"]) {
    for (const below of [PAGE, CARD, INNER].map(surface)) {
      const [r, g, b, alpha] = colour(person);
      for (const background of [below, over([r, g, b, alpha * tint], below)]) {
        const ratio = contrast(colour(person), background);
        assert.ok(ratio >= 4.5, `${person}: ${ratio.toFixed(2)}`);
      }
    }
  }
});

test("a chosen name or option in a form is readable, and its border and tick stand out", () => {
  const share = Number(/\.choice:has\(:checked\) \{[^}]*var\(--on\) (\d+)%, var\(--bg-secondary\)/.exec(readFileSync(new URL("../overlays.css", import.meta.url), "utf8"))[1]) / 100;
  for (const name of [...PEOPLE, "--text-secondary", "--text-link"]) {
    const [r, g, b, alpha] = colour(name);
    const ratio = contrast(colour(name), over([r, g, b, alpha * share], surface(CARD)));
    assert.ok(ratio >= 4.5, `${name}: ${ratio.toFixed(2)}`);
  }
});

test("the chosen name above a Trip is readable on its filled pill", () => {
  for (const person of [...PEOPLE, "--text-secondary"]) {
    const ratio = contrast(colour("--ink-on-light"), over(colour(person), surface(PAGE)));
    assert.ok(ratio >= 4.5, `${person}: ${ratio.toFixed(2)}`);
  }
});

// OKLab: equal distances look equally different. Under about 0.05, two chips look the same.
function oklab(name) {
  const [r, g, b] = linear(colour(name).slice(0, 3));
  const [l, m, s] = [[0.4122, 0.5363, 0.0514], [0.2119, 0.6807, 0.1074], [0.0883, 0.2817, 0.63]].map(([x, y, z]) => Math.cbrt(x * r + y * g + z * b));
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
test("no two Passengers look alike, nor like an action, a hotel or a warning", () => {
  assert.equal(PEOPLE.length, PERSON_COLOURS);
  const taken = ["--text-link", "--accent-blue", "--accent-teal", "--color-orange", "--color-red"];
  for (const [i, person] of PEOPLE.entries()) {
    for (const other of [...PEOPLE.slice(0, i), ...taken]) {
      const distance = Math.hypot(...oklab(person).map((value, axis) => value - oklab(other)[axis]));
      assert.ok(distance >= 0.09, `${person} and ${other}: ${distance.toFixed(3)}`);
    }
  }
});
