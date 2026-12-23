// What stands beside a Trip on a wide screen.
import test from "node:test";
import assert from "node:assert/strict";
import { toFlight } from "../src/flight.js";
import { bookingCodes, sideHtml } from "../src/tripSide.js";

const fly = (number, from, to, day, pnr) => toFlight({ id: number, flight_number: number, pnr, passenger_names: ["Anna"], departure_airport_code: from, arrival_airport_code: to, departure_scheduled_local: `${day}T10:00`, arrival_scheduled_local: `${day}T12:00` });
const hotel = (from, to, name = "Alpina", code = null) => ({ hotel_name: name, confirmation_id: code, check_in_date: from, check_out_date: to });
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const OUT = fly("LH 1", "FRA", "BCN", "2027-10-08", "KLM678");
const BACK = fly("LH 2", "BCN", "FRA", "2027-10-15", "KLM678");

test("each booking code stands once, with all it books", () => {
  assert.deepEqual(bookingCodes([OUT, BACK, fly("LX 3", "FRA", "ZRH", "2027-11-01", "")], [hotel("2027-10-08", "2027-10-12", "Rambla", "HR-1"), hotel("2027-10-12", "2027-10-15")]), [
    { code: "KLM678", what: "LH 1, LH 2" }, { code: "HR-1", what: "Rambla" }
  ]);
});

test("a stay says how many nights have no hotel, also to a screen reader", () => {
  const html = sideHtml([OUT, BACK], [hotel("2027-10-08", "2027-10-12")]);
  assert.match(text(html), /^Nights 8 ?– ?15 Oct 7 nights, 3 still without a hotel Booking codes KLM678 LH 1, LH 2 KLM678 Copy$/u);
  assert.match(html, /aria-label="4 nights with a hotel, 3 nights still without a hotel"/);
  assert.match(html, /<b>3 still without a hotel<\/b>/);
  assert.match(text(sideHtml([OUT, BACK], [])), /7 nights, no hotel/);
  assert.match(text(sideHtml([OUT, BACK], [hotel("2027-10-08", "2027-10-15")])), /Oct 7 nights Booking/);
});

test("names are text, and an empty Trip shows nothing", () => {
  assert.doesNotMatch(sideHtml([], [hotel("2027-10-08", "2027-10-12", "<img src=x>", '"><img src=x>')]), /<img/);
  assert.equal(sideHtml([], []).trim(), "");
});

test("only a gap that is still ahead, in a Trip with a hotel, stands out", () => {
  const some = [hotel("2027-10-08", "2027-10-12")];
  const loud = (hotels, today) => /<b>|class="gap"/.test(sideHtml([OUT, BACK], hotels, today));
  assert.deepEqual([loud(some, "2027-09-01"), loud(some, "2027-10-13"), loud(some, "2027-10-15"), loud([], "2027-09-01")], [true, true, false, false]);
  assert.match(text(sideHtml([OUT, BACK], some, "2027-10-15")), /7 nights, 3 without a hotel/);
});

test("a missing way back is said while the Trip is not over", () => {
  const said = (today) => /No way back/.test(sideHtml([OUT], [hotel("2027-10-08", "2027-10-12")], today));
  assert.match(text(sideHtml([OUT], [], "2027-09-01")), /No way back to Frankfurt yet: Anna/);
  assert.deepEqual([said("2027-10-12"), said("2027-10-13")], [true, false]);
  assert.doesNotMatch(sideHtml([OUT, BACK], [], "2027-09-01"), /No way back/);
});

test("the orange number counts only what is still ahead", () => {
  const html = sideHtml([OUT, BACK], [hotel("2027-10-08", "2027-10-10")], "2027-10-13");
  assert.match(html, /<b>2 still without a hotel<\/b>/);
  assert.match(text(html), /7 nights, 3 without a hotel, 2 still without a hotel/);
  assert.match(html, /aria-label="2 nights with a hotel, 3 nights without a hotel, 2 nights still without a hotel"/);
});

test("with a Passenger chosen, the codes, nights and way back are theirs", () => {
  const leg = (number, from, to, day, pnr, passengers) => ({ ...fly(number, from, to, day, pnr), passengers });
  const legs = [leg("LH 1", "FRA", "BCN", "2027-10-08", "ANNA22", ["Anna"]), leg("LH 1", "FRA", "BCN", "2027-10-08", "BEN222", ["Ben"]), leg("LH 2", "BCN", "FRA", "2027-10-10", "BEN222", ["Ben"])];
  const hotels = [{ ...hotel("2027-10-08", "2027-10-10", "Rambla", "HR-B"), passenger_names: ["Ben"] }, { ...hotel("2027-10-08", "2027-10-09", "Gracia", "HR-A"), passenger_names: ["Anna"] }];
  const [anna, ben] = ["Anna", "Ben"].map((name) => text(sideHtml(legs, hotels, "2027-09-01", name)));
  assert.match(anna, /No way back to Frankfurt yet: Anna .*1 night Booking codes ANNA22 .*HR-A/);
  assert.doesNotMatch(anna, /BEN222|HR-B/);
  assert.match(ben, /2 nights Booking codes BEN222 .*HR-B/);
  assert.doesNotMatch(ben, /No way back|ANNA22|HR-A/);
});

test("a way back or a hotel without Passengers may be the chosen one's: nothing is said to be missing", () => {
  const legs = [OUT, { ...BACK, passengers: [], pnr: "NOBODY" }, { ...OUT, passengers: ["Ben"] }];
  const said = text(sideHtml(legs, [hotel("2027-10-08", "2027-10-15", "Rambla", "HR-1")], "2027-09-01", "Anna"));
  assert.match(said, /7 nights Booking codes KLM678/);
  assert.doesNotMatch(said, /No way back|without a hotel|NOBODY|HR-1/);
});
