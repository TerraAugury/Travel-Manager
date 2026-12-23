// The boarding pass of a train.
import test from "node:test";
import assert from "node:assert/strict";
import { boardingPass, flightSummary } from "../src/flightCards.js";
import { boardingPasses } from "../src/passes.js";
import { toTrain } from "../src/train.js";
import { trainRow } from "./trains.js";

const at = (time) => `2999-09-24T${time}`;
const train = (...row) => toTrain(trainRow(...row), "t1");
const text = (html) => html.replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const only = (...legs) => boardingPass(boardingPasses(legs)[0]);
const DIRECT = train("ICE 585", ["Hamburg Hbf", at("09:01")], ["München Hbf", at("14:41")], ["Anna"], { id: "x1", booking_reference: "R1" });

test("a direct train shows its stations, times and duration, and how to change it", () => {
  const html = only(DIRECT);
  assert.match(text(html), /^ICE 585 DB Hamburg Hbf 09:01 5h 40m München Hbf 14:41 Anna/);
  assert.match(html, /<span class="pass-plane pass-train">/);
  assert.match(html, /data-row="train /);
  assert.match(text(html), /Booking reference R1 Copy Edit train ICE 585, Anna Delete train ICE 585, Anna$/);
  assert.match(html, /data-edit-train="x1" data-trip-id="t1"/);
  assert.match(html, /data-del-train="x1" data-trip-id="t1"/);
  assert.doesNotMatch(html, /\?|PNR|flight="|airport"/i);
});

test("a journey with a change says where, and how long the Layover is", () => {
  const html = only(train("ICE 175", ["Hamburg Hbf", at("09:34")], ["Berlin Südkreuz", at("11:35")], ["Anna"]), train("ICE 1507", ["Berlin Südkreuz", at("11:43")], ["München Hbf", at("15:31")], ["Anna"]));
  assert.match(text(html), /^ICE 175, ICE 1507 DB Hamburg Hbf 09:34 1 change Berlin Südkreuz 5h 57m München Hbf 15:31/);
  assert.match(text(html), /Layover 8m in Berlin Südkreuz/);
  assert.match(text(html), /No booking reference/);
});

test("a station's name is shown as text, whatever it contains", () => {
  const html = only(train("TER 1", ["<b>Gare d'Avignon</b>", at("09:00")], ["Lyon Part Dieu", at("10:00")], ["Anna"]));
  assert.doesNotMatch(html, /<b>/);
  assert.match(html, /&lt;b&gt;Gare d/);
});

test("the question before deleting a train names its stations and people", () => {
  assert.equal(flightSummary(DIRECT, "Bavaria"), "Hamburg Hbf to München Hbf, Tue 24 Sept 2999, for Anna, in the trip Bavaria.");
});
