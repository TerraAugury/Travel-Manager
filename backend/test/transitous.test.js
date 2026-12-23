// The one place that talks to Transitous, on a fake network.
import test from "node:test";
import assert from "node:assert/strict";
import { buildTransitous } from "../src/services/transitous.js";
import { direct, leg } from "./transitousAnswers.js";

const HAMBURG = { latitude: 53.55, longitude: 10.01 };
const MUENCHEN = { latitude: 48.14, longitude: 11.56 };
const QUERY = { from: HAMBURG, to: MUENCHEN, date: "2027-07-17", time: "09:00", timezone: "Europe/Berlin" };
const stop = (name, country, modes, lat = 1, lon = 1) => ({ name, country, modes, lat, lon, tz: "Europe/Paris", id: "x" });

function service(answer, status = 200) {
  const calls = [];
  const fetchFn = async (url, options) => {
    calls.push({ url: new URL(url), options });
    if (answer instanceof Error) throw answer;
    return new Response(typeof answer === "string" ? answer : JSON.stringify(answer), { status });
  };
  return { calls, transitous: buildTransitous({ contact: "https://example.org", fetchFn }) };
}

test("a search asks for trains at the time of the departure station", async () => {
  const { calls, transitous } = service(direct);
  const { journeys, later } = await transitous.searchTrains(QUERY);
  assert.equal(journeys[0].trains[0].trainNumber, "ICE 585");
  assert.equal(later, "LATER|1");
  const [{ url, options }] = calls;
  assert.equal(url.origin + url.pathname, "https://api.transitous.org/api/v5/plan");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    fromPlace: "53.55,10.01", toPlace: "48.14,11.56", time: "2027-07-17T07:00:00.000Z", numItineraries: "6",
    transitModes: "HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL"
  });
  assert.equal(options.headers["User-Agent"], "TravelManager/1.0 (https://example.org)");
  assert.ok(options.signal instanceof AbortSignal);
  await transitous.searchTrains({ ...QUERY, cursor: "LATER|1" });
  assert.equal(calls[1].url.searchParams.get("pageCursor"), "LATER|1");
});

test("stations are railway stations, each once, and at most eight", async () => {
  const more = Array.from({ length: 9 }, (_, i) => stop(`Paris ${i}`, "FR", ["REGIONAL_RAIL"]));
  const { calls, transitous } = service([stop("Paris", "CA", ["BUS"]), stop("Paris-Est", "FR", ["HIGHSPEED_RAIL", "BUS"], 48.877, 2.359), stop("Paris-Est", "FR", ["REGIONAL_RAIL"]), ...more]);
  const stations = await transitous.findStations("Paris");
  assert.deepEqual(stations[0], { name: "Paris-Est", country: "FR", latitude: 48.877, longitude: 2.359, timezone: "Europe/Paris" });
  assert.equal(stations.length, 8);
  assert.equal(new Set(stations.map(({ name }) => name)).size, 8);
  assert.deepEqual(Object.fromEntries(calls[0].url.searchParams), { text: "Paris", type: "STOP", mode: "HIGHSPEED_RAIL,LONG_DISTANCE,NIGHT_RAIL,REGIONAL_FAST_RAIL,REGIONAL_RAIL" });
});

test("the station at a place is the nearest one with trains, else the nearest one", async () => {
  const bus = stop("Lugano, Stazione", "CH", ["BUS"], 46.005, 8.947);
  const far = stop("Lugano-Paradiso", "CH", ["REGIONAL_RAIL"], 45.99, 8.95);
  const near = stop("Lugano", "CH", ["LONG_DISTANCE"], 46.0055, 8.9465);
  assert.equal((await service([bus, far, near]).transitous.stationAt(46.005, 8.947)).name, "Lugano");
  assert.equal((await service([bus]).transitous.stationAt(46.005, 8.947)).name, "Lugano, Stazione");
  assert.equal(await service([]).transitous.stationAt(46.005, 8.947), null);
});

test("a trip gives its train, and an id that is no longer known gives nothing", async () => {
  const train = leg("ICE 585", "hamburg", "2027-02-17T08:01:00Z", "muenchen", "2027-02-17T13:41:00Z");
  const { calls, transitous } = service({ legs: [train] });
  assert.equal((await transitous.tripLeg("id 1")).displayName, "ICE 585");
  assert.equal(calls[0].url.searchParams.get("tripId"), "id 1");
  for (const status of [400, 404]) assert.equal(await service({ error: "trip not found" }, status).transitous.tripLeg("old"), null);
});

for (const [what, answer, status] of [
  ["fails", { error: "x" }, 500], ["does not answer", new DOMException("late", "TimeoutError")],
  ["answers with a web page", "<html>"], ["answers without times", { itineraries: [{ legs: [{ mode: "RAIL" }] }] }],
  ["refuses the request", {}, 429]
]) {
  test(`when Transitous ${what}, the User gets a reason`, async () => {
    const { transitous } = service(answer, status);
    const unavailable = { status: 502, message: "The train service did not answer. Try again, or enter the train by hand." };
    await assert.rejects(transitous.searchTrains(QUERY), unavailable);
    if (!answer.itineraries) await assert.rejects(transitous.tripLeg("id"), unavailable);
  });
}
