import test from "node:test";
import assert from "node:assert/strict";
import { renderAllTripsDetails } from "../src/insightsModules/tripStats.js";

test("one flight saved in two Trips is one flight, in total and for its Passenger", () => {
  const record = (id, flightNumber) => ({ id, paxNames: ["Ben"], route: { flightNumber, departure: { iata: "PMI", scheduledLocal: "2026-06-18T14:20" }, arrival: { iata: "ZRH" } } });
  const element = () => ({ innerHTML: "", classList: { add() {}, remove() {} } });
  const [stats, people] = [element(), element()];
  renderAllTripsDetails([{ id: "a", records: [record("1", "LX 794")] }, { id: "b", records: [record("2", "LX794")] }], stats, people, element());
  assert.match(stats.innerHTML, /2 trips, 1 flight,/);
  assert.match(people.innerHTML, /2 trips, 1 flight</);
});
