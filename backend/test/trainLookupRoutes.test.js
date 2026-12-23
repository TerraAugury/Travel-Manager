// Stations, search and live status, with the real app on a fake Transitous.
import assert from "node:assert/strict";
import { sqliteTest, openApp, STRANGER, TRIP_A } from "./sqliteD1.js";
import { direct } from "./transitousAnswers.js";

const SEARCH = "/trains/search?from=53.55,10.01&to=48.14,11.56&date=2027-02-17&time=09:00&tz=Europe/Berlin";
const ID = "id-ICE 585-2027-02-17T08:01:00Z";
const TRAIN = {
  trainNumber: "ICE 585", departureStationName: "Hamburg Hbf", departureCountry: "DE", departureLatitude: 53.5527, departureLongitude: 10.0069,
  departureScheduledLocal: "2027-02-17T09:01", arrivalStationName: "München Hbf", arrivalCountry: "DE", arrivalLatitude: 48.1405, arrivalLongitude: 11.5583
};
const [, leg] = direct.itineraries[0].legs;
const LATE = { legs: [{ ...leg, realTime: true, from: { ...leg.from, departure: "2027-02-17T08:06:00Z", track: "14" }, to: { ...leg.to, arrival: "2027-02-17T13:41:00Z" }, intermediateStops: [] }] };

// answers: endpoint -> its answer, or a function of the parameters. A number is an HTTP error.
async function open(answers = {}, env = { TRANSITOUS_CONTACT: "https://example.org" }) {
  const asked = [];
  const fetchFn = async (address) => {
    const url = new URL(address);
    const endpoint = url.pathname.split("/").pop();
    asked.push(endpoint);
    const answer = typeof answers[endpoint] === "function" ? await answers[endpoint](url.searchParams) : answers[endpoint];
    return typeof answer === "number" ? new Response("{}", { status: answer }) : Response.json(answer);
  };
  const app = await openApp({ env, fetchFn });
  const addTrain = async (change = {}) => {
    const { body } = await app.call("POST", `/trips/${TRIP_A}/trains`, { trains: [{ ...TRAIN, ...change }] });
    return `/trips/${TRIP_A}/trains/${body.items[0].id}/live`;
  };
  const saved = () => app.db.prepare("SELECT * FROM train_records").get();
  return { ...app, asked, addTrain, saved };
}

sqliteTest("without a contact there is no search, but trains can be added by hand", async () => {
  const app = await open({}, {});
  const off = { status: 503, body: { error: "Train search is not set up on this server." } };
  const live = await app.addTrain();
  for (const [method, path] of [["GET", "/trains/stations?q=Hamburg"], ["GET", SEARCH], ["POST", live]]) assert.deepEqual(await app.call(method, path), off);
  assert.deepEqual(app.asked, []);
});

sqliteTest("stations by name, and the one at a place", async () => {
  const stop = { name: "Hamburg Hbf", country: "DE", lat: 53.55, lon: 10.01, tz: "Europe/Berlin", modes: ["LONG_DISTANCE"] };
  const app = await open({ geocode: [stop], "reverse-geocode": [stop] });
  const items = [{ name: "Hamburg Hbf", country: "DE", latitude: 53.55, longitude: 10.01, timezone: "Europe/Berlin" }];
  assert.deepEqual(await app.call("GET", "/trains/stations?q=Hamburg"), { status: 200, body: { items } });
  assert.deepEqual(await app.call("GET", "/trains/stations?at=53.55,10.01"), { status: 200, body: { items } });
  for (const query of ["", "?q=H", `?q=${"x".repeat(81)}`, "?at=53.55", "?at=95,10", "?at=a,b"]) assert.equal((await app.call("GET", `/trains/stations${query}`)).status, 400, query);
});

sqliteTest("a search gives journeys and the way to later ones", async () => {
  const app = await open({ plan: direct });
  const { status, body } = await app.call("GET", SEARCH);
  assert.equal(status, 200);
  assert.deepEqual([body.journeys[0].trains[0].trainNumber, body.later], ["ICE 585", "LATER|1"]);
  for (const [good, bad] of [["from=53.55,10.01", "from=x"], ["date=2027-02-17", "date=17.2.27"], ["date=2027-02-17", "date=2027-02-31"], ["time=09:00", "time=25:00"], ["tz=Europe/Berlin", "tz=Mars"]]) {
    assert.equal((await app.call("GET", SEARCH.replace(good, bad))).status, 400, bad);
  }
});

sqliteTest("a User can search 60 times in 15 minutes", async () => {
  const app = await open({ plan: direct });
  for (let i = 0; i < 60; i += 1) assert.equal((await app.call("GET", SEARCH)).status, 200);
  assert.equal((await app.call("GET", SEARCH)).status, 429);
  assert.equal(app.asked.length, 60);
});

sqliteTest("a train saved from the search gets its live status by its id, and again only after 2 minutes", async () => {
  const app = await open({ trip: LATE });
  const live = await app.addTrain({ providerTripIds: ID });
  const first = await app.call("POST", live);
  assert.deepEqual([first.status, first.body.live.departureLocal, first.body.live.departurePlatform], [200, "2027-02-17T09:06", "14"]);
  assert.deepEqual(await app.call("POST", live), first);
  assert.deepEqual(app.asked, ["trip"]);
  app.db.prepare("UPDATE train_records SET live_at = live_at - 121000").run();
  await app.call("POST", live);
  assert.deepEqual(app.asked, ["trip", "trip"]);
});

for (const [what, change] of [["typed by hand", { trainNumber: "ice585" }], ["typed with another name", { trainNumber: "IC 585" }], ["whose id is out of date", { providerTripIds: "old" }]]) {
  sqliteTest(`a train ${what} is found by its number and departure, and keeps the id`, async () => {
    let from = "";
    const app = await open({ plan: (params) => { from = params.get("time"); return direct; }, trip: (params) => (params.get("tripId") === ID ? LATE : 404) });
    const { status, body } = await app.call("POST", await app.addTrain(change));
    assert.deepEqual([status, body.live.known], [200, true]);
    assert.equal(app.saved().provider_trip_ids, ID);
    assert.equal(from, "2027-02-17T07:46:00.000Z"); // before it leaves: Transitous also walks to the platform
  });
}

sqliteTest("another train at that time is not this one", async () => {
  for (const change of [{ trainNumber: "ICE 787" }, { departureScheduledLocal: "2027-02-17T09:31" }]) {
    const app = await open({ plan: direct, trip: LATE });
    const { status, body } = await app.call("POST", await app.addTrain(change));
    assert.equal(status, 200);
    assert.deepEqual([body.live.known, body.live.cancelled, body.live.departureLocal, app.saved().provider_trip_ids], [false, false, null, null]);
  }
});

sqliteTest("when Transitous fails, what was known stays", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = await open({ trip: 500 });
  const live = await app.addTrain({ providerTripIds: ID });
  app.db.prepare("UPDATE train_records SET live_json = '{\"known\":true}', live_at = 5").run();
  const before = app.saved();
  assert.equal((await app.call("POST", live)).status, 503);
  assert.deepEqual(app.saved(), before);
});

sqliteTest("a train without a location, and a User without access, ask nothing of Transitous", async () => {
  const app = await open({ trip: LATE, plan: direct });
  const live = await app.addTrain();
  assert.equal((await app.call("POST", live, null, STRANGER)).status, 404);
  assert.equal((await app.call("POST", live.replace(/trains\/[^/]+/, "trains/x"))).status, 400);
  app.db.prepare("UPDATE train_records SET arrival_latitude = NULL, arrival_longitude = NULL").run();
  assert.deepEqual(await app.call("POST", live), { status: 400, body: { error: "This train has no station location, so there is no live status." } });
  assert.deepEqual(app.asked, []);
});

sqliteTest("a train that is corrected while Transitous answers does not get the old status", async () => {
  let id = "";
  let app = null;
  const correct = () => app.call("PATCH", `/trips/${TRIP_A}/trains/${id}`, { ...TRAIN, departureScheduledLocal: "2027-02-17T10:01", providerTripIds: null });
  let answered = null;
  app = await open({ trip: async () => { answered ||= correct(); await answered; return LATE; } });
  const live = await app.addTrain({ providerTripIds: ID });
  id = live.split("/").at(-2);
  const { status, body } = await app.call("POST", live);
  assert.equal((await answered).status, 200);
  assert.deepEqual([status, body.error], [409, "This train was just changed. Refresh it again."]);
  assert.deepEqual([app.saved().departure_scheduled_local, app.saved().live_json, app.saved().provider_trip_ids], ["2027-02-17T10:01", null, null]);
});

sqliteTest("two people who refresh one train at the same time both get its status", async () => {
  const app = await open({ plan: direct, trip: LATE });
  const live = await app.addTrain(); // without an id: the first answer stores one
  const answers = await Promise.all([app.call("POST", live), app.call("POST", live)]);
  assert.deepEqual(answers.map(({ status, body }) => [status, body.live?.known]), [[200, true], [200, true]]);
});
