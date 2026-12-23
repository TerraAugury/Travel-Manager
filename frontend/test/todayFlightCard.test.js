import test from "node:test";
import assert from "node:assert/strict";
import { toFlight } from "../src/flight.js";
import { liveStatus, liveTime } from "../src/insightsModules/todayFlightCard.js";

const flight = (extra = {}) => toFlight({
  id: "f1", flightNumber: "BA123", departureCode: "LHR", arrivalCode: "JFK", passengerNames: ["Alice"],
  departureScheduled: "2026-03-08T08:00:00Z", arrivalScheduled: "2026-03-08T11:30:00Z", ...extra
});
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

test("a revised or predicted time shows at its own end, late or early in words", () => {
  const lookup = { revisedDepartureTime: "2026-03-08T08:11:00Z", predictedArrivalTime: "2026-03-08T11:24:00Z" };
  assert.equal(text(liveTime(flight(), "departure", lookup)), "now 08:11 late");
  assert.match(liveTime(flight(), "departure", lookup), /live-time late/);
  assert.equal(text(liveTime(flight(), "arrival", lookup)), "now 11:24 early");
});

test("a time that is unknown, or as scheduled, adds nothing", () => {
  assert.equal(liveTime(flight(), "departure", null), "");
  assert.equal(liveTime(flight(), "departure", { predictedArrivalTime: "2026-03-08T11:24:00Z" }), "");
  assert.equal(liveTime(flight(), "departure", { revisedDepartureTime: "2026-03-08 08:00Z" }), "");
});

test("live UTC times are shown, and compared, on the airport's own clock", () => {
  const local = flight({ departureScheduledLocal: "2026-03-08T09:00", arrivalScheduledLocal: "2026-03-08T07:30" });
  const lookup = {
    revisedDepartureTime: "2026-03-08 08:11Z", departure_timezone: "Europe/Paris",
    predictedArrivalTime: "2026-03-08T11:24:00Z", arrival_timezone: "America/New_York"
  };
  assert.equal(text(liveTime(local, "departure", lookup)), "now 09:11 late");
  assert.equal(text(liveTime(local, "arrival", lookup)), "now 07:24 early");
});

test("a time after midnight is late, not early", () => {
  const night = flight({ departureScheduledLocal: "2026-03-08T23:50" });
  assert.equal(text(liveTime(night, "departure", { revisedDepartureTime: "2026-03-09 00:20" })), "now 00:20 late");
});

test("gate, terminal, desk and belt show only when they are known", () => {
  assert.doesNotMatch(text(liveStatus(flight(), { note: "", lookup: { gate: "-" } })), /Gate|Terminal|desk|belt/);
  const lookup = { terminal: "2", checkInDesk: "301", gate: "A12", baggageBelt: "7" };
  assert.match(text(liveStatus(flight(), { note: "", lookup })), /Terminal 2 Check-in desk 301 Gate A12 Baggage belt 7/);
});

test("without a live status none is claimed", () => {
  assert.equal(text(liveStatus(flight(), { id: "x", note: "" })), "Refresh status of BA123");
  assert.match(liveStatus(flight(), { note: "", status: "Delayed" }), /live-status late">Delayed</);
});
