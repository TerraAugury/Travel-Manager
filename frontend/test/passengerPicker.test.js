import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerYes, el, pressCard, pressEscape, question, server, settle, typeDeparture } from "./fakeApp.js";
import { net, openApp, release, signedInDevice, signOut } from "./fakeDevice.js";
import { pressEnter, save, sent, shown, tap, type } from "./fakePassengers.js";

const flight = (id, ...names) => ({
  id, flight_number: id.toUpperCase(), passenger_names: names, created_at: "2026-01-01 08:00:00", departure_airport_code: "FRA",
  arrival_airport_code: "LHR", departure_scheduled: "2999-03-02T08:00:00.000Z", departure_scheduled_local: "2999-03-02T08:00"
});
const HOTEL = { id: "h1", hotel_name: "Alpina", check_in_date: "2999-02-01", check_out_date: "2999-02-05", pax_count: 2, payment_type: "prepaid", passenger_names: ["Bob"] };

// Trip t1 (selected): Bob, twice. The other Trip: Alice and Clara, once.
beforeEach(async () => {
  alerts.length = 0;
  sent.length = 0;
  await signedInDevice();
  server.trips.push({ id: "t2", name: "Other", start_date: "2999-03-01", end_date: "2999-03-02", flights: [flight("two", "Alice", "Clara")] });
  Object.assign(server.trips[0], { flights: [flight("one", "Bob"), flight("again", "Bob")], hotels: [{ ...HOTEL }], passengers: [{ name: "Bob" }] });
  await openApp();
});

for (const form of ["flight", "hotel"]) {
  const add = () => { el(`add-${form}-btn`).dispatch("click"); typeDeparture(); };
  const edit = () => pressCard(`edit-${form}`, form === "flight" ? "one" : "h1");

  test(`${form}: every Passenger can be tapped, and nobody is chosen yet`, () => {
    add();
    assert.deepEqual(Object.entries(shown(form)), [["Bob", false], ["Alice", false], ["Clara", false]]);
  });

  test(`${form}: the names used most often come first, on whatever Trip`, async () => {
    server.trips[1].flights.push(flight("three", "Clara"), flight("four", "Clara"));
    await openApp();
    add();
    type(form, "Aaron");
    pressEnter(form);
    assert.deepEqual(Object.keys(shown(form)), ["Clara", "Bob", "Alice", "Aaron"]);
  });

  test(`${form}: tapped names are saved`, async () => {
    add();
    tap(form, "Clara");
    tap(form, "Bob");
    tap(form, "Bob");
    assert.deepEqual((await save(form)).passengerNames, ["Clara"]);
  });

  test(`${form}: editing shows its own Passengers as chosen`, async () => {
    edit();
    assert.deepEqual(shown(form), { Bob: true, Alice: false, Clara: false });
    tap(form, "Alice");
    assert.deepEqual((await save(form)).passengerNames, ["Bob", "Alice"]);
  });

  test(`${form}: adding after an edit starts with nobody chosen`, () => {
    edit();
    type(form, "Half typed");
    add();
    assert.deepEqual(shown(form), { Bob: false, Alice: false, Clara: false });
    assert.equal(el(`${form}-passenger-new`).value, "");
  });

  test(`${form}: a name typed with capitals corrects a known one, a hasty lower-case one does not`, async () => {
    server.trips[0].passengers = [{ name: "bob" }];
    server.trips[0].flights = [flight("one", "bob"), flight("again", "bob")];
    await openApp();
    add();
    type(form, "Bob");
    pressEnter(form);
    type(form, "alice");
    pressEnter(form);
    assert.deepEqual((await save(form)).passengerNames, ["Bob", "Alice"]);
  });

  test(`${form}: Enter adds a new name, without submitting the form`, () => {
    add();
    type(form, "  Zoe   Ann ");
    assert.equal(pressEnter(form), false);
    assert.equal(shown(form)["Zoe Ann"], true);
    assert.equal(el(`${form}-passenger-new`).value, "");
  });

  test(`${form}: the Add button adds a new name`, () => {
    add();
    type(form, "Zoe");
    el(`${form}-passenger-add-btn`).dispatch("click");
    assert.equal(shown(form).Zoe, true);
  });

  test(`${form}: a known name typed in other letters selects that Passenger`, () => {
    add();
    type(form, "alice");
    pressEnter(form);
    assert.deepEqual(shown(form), { Bob: false, Alice: true, Clara: false });
  });

  test(`${form}: a name typed but not added is saved too`, async () => {
    add();
    tap(form, "Alice");
    type(form, "Zoe");
    assert.deepEqual((await save(form)).passengerNames, ["Alice", "Zoe"]);
  });

  for (const [what, change] of [["a tapped name", () => tap(form, "Alice")], ["a typed name", () => type(form, "Zoe")]]) {
    test(`${form}: Escape asks before discarding ${what}`, async () => {
      add();
      change();
      await pressEscape();
      assert.match(question(), /not been saved/);
      await answerYes();
    });
  }

  test(`${form}: a name tapped on and off again is nothing to discard`, async () => {
    el(`add-${form}-btn`).dispatch("click");
    tap(form, "Alice");
    tap(form, "Alice");
    await pressEscape();
    assert.equal(question(), "");
  });

  test(`${form}: after signing out no name is left in the page`, async () => {
    add();
    await signOut();
    assert.deepEqual(shown(form), {});
  });
}

test("names that arrive while the form is open are added, and the chosen ones stay", async () => {
  el("add-flight-btn").dispatch("click");
  tap("flight", "Alice");
  type("flight", "Half typed");
  server.trips[0].passengers.push({ name: "David" });
  await save("hotel"); // refreshes the page behind the flight form
  assert.deepEqual(shown("flight"), { Bob: false, David: false, Alice: true, Clara: false });
  assert.equal(el("flight-passenger-new").value, "Half typed");
});

test("looking up a flight keeps the chosen Passengers and the name being typed", async () => {
  const lookup = "/flights/lookup?fn=LH1&provider=aerodatabox&date=2999-02-01";
  el("add-flight-btn").dispatch("click");
  Object.assign(el("flight-number"), { value: "LH1" });
  el("flight-lookup-date").value = "2999-02-01";
  tap("flight", "Alice");
  net.hold = lookup;
  el("flight-lookup-btn").dispatch("click");
  await settle();
  type("flight", "Zoe");
  await release();
  assert.match(el("flight-lookup-status").textContent, /Details/);
  typeDeparture();
  assert.deepEqual((await save("flight")).passengerNames, ["Alice", "Zoe"]);
});
