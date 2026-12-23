import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerNo, answerYes, el, pressCard, question, server, settle } from "./fakeApp.js";
import { net, openApp, signedInDevice, signInFormShown } from "./fakeDevice.js";

const { getState } = await import("../src/state.js");

beforeEach(async () => { alerts.length = 0; await signedInDevice(); server.requests = []; });

async function chooseImportFile(trips) {
  const text = JSON.stringify(trips);
  el("import-file").files = [{ size: text.length, text: async () => text }];
  el("import-file").dispatch("change");
  await settle();
}

test("importing says how many Trips it replaces, and keeps them if the User declines", async () => {
  await chooseImportFile([{ name: "A" }, { name: "B" }]);
  assert.match(question(), /your 1 trip .*2 trips.*Notes, sharing and dates you set are not in the file/);
  await answerNo();
  assert.deepEqual(server.requests, []);
  assert.deepEqual(alerts, []);
  assert.equal(server.trips.length, 1);
});

for (const [name, content] of [["an empty list", []], ["no list of trips", { settings: {} }], ["nothing", null]]) {
  test(`a file with ${name} is refused and the Trips stay`, async () => {
    await chooseImportFile(content);
    assert.equal(question(), "");
    assert.deepEqual(server.requests, []);
    assert.deepEqual(alerts, ["Import failed: This file contains no trips. Your trips were not changed."]);
  });
}

test("importing replaces the Trips once the User agrees", async () => {
  await chooseImportFile([{ name: "Imported" }]);
  await answerYes();
  assert.deepEqual(server.requests, ["PUT /sync/trips"]);
  assert.match(alerts[0], /Import successful: 1 trip/);
});

test("the count of Trips to replace leaves out those shared by others", async () => {
  server.trips.push({ id: "theirs", name: "Theirs", is_shared: 1, flights: [] });
  await openApp();
  await chooseImportFile([{ name: "Imported" }]);
  assert.match(question(), /your 1 trip /);
  await answerNo();
});

test("importing with an ended session shows the sign-in form", async () => {
  net.session = false;
  el("import-file").files = [{ size: 2, name: "t.json", text: async () => '[{"name":"A"}]' }];
  el("import-file").dispatch("change");
  await settle();
  await answerYes();
  assert.equal(signInFormShown(), true);
  assert.deepEqual(alerts, []);
});

const HOTEL = { id: "h1", hotel_name: "Alpina", check_in_date: "2999-02-01", check_out_date: "2999-02-05", pax_count: 2, payment_type: "pay_at_hotel", passenger_names: ["Alice"] };
async function withHotel() {
  server.trips[0].hotels = [{ ...HOTEL }];
  await openApp();
}

test("a hotel can be edited: the form shows it and Save changes that hotel", async () => {
  await withHotel();
  pressCard("edit-hotel", "h1");
  assert.equal(el("hotel-overlay").getAttribute("aria-hidden"), "false");
  assert.equal(el("hotel-overlay-title").textContent, "Edit hotel");
  assert.equal(el("hotel-payment").value, "pay_at_hotel");
  el("hotel-name").value = "Alpina Zermatt";
  el("hotel-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["PATCH /trips/t1/hotels/h1"]);
  assert.match(el("trip-events-list").innerHTML, /Alpina Zermatt/);
});

test("Add Hotel after a cancelled edit adds a hotel and leaves the edited one alone", async () => {
  await withHotel();
  pressCard("edit-hotel", "h1");
  el("cancel-hotel-btn").dispatch("click");
  el("add-hotel-btn").dispatch("click");
  el("hotel-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["POST /trips/t1/hotels"]);
});

test("saving a hotel that is gone meanwhile says so instead of adding it again", async () => {
  await withHotel();
  pressCard("edit-hotel", "h1");
  server.trips[0].hotels = [];
  el("trip-select").value = "t1";
  el("trip-select").dispatch("change");
  await settle();
  el("hotel-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, []);
  assert.equal(alerts.length, 1);
});

test("the Owner can rename a Trip", async () => {
  el("trip-rename-btn").dispatch("click");
  assert.equal(el("trip-overlay").getAttribute("aria-hidden"), "false");
  assert.equal(el("trip-edit-name").value, "Trip");
  el("trip-edit-name").value = "Spain";
  el("trip-edit-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["PATCH /trips/t1"]);
  assert.equal(getState().trips[0].name, "Spain");
  assert.equal(el("trip-overlay").getAttribute("aria-hidden"), "true");
});

test("a blank name is refused, not silently ignored", async () => {
  el("trip-rename-btn").dispatch("click");
  el("trip-edit-name").value = "  ";
  el("trip-edit-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, []);
  assert.equal(alerts.length, 1);
  assert.equal(el("trip-overlay").getAttribute("aria-hidden"), "false");
});

test("a rename goes to the Trip it was opened for, even if another one is selected meanwhile", async () => {
  server.trips.push({ id: "t2", name: "Other", start_date: "2999-03-01", end_date: "2999-03-02", flights: [] });
  await openApp();
  el("trip-rename-btn").dispatch("click");
  el("trip-edit-name").value = "Spain";
  el("trip-select").value = "t2";
  el("trip-select").dispatch("change");
  await settle();
  assert.equal(el("trip-edit-name").value, "Spain");
  el("trip-edit-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["PATCH /trips/t1"]);
});

test("Rename is not offered on a Trip shared by someone else", async () => {
  assert.equal(el("trip-rename-btn").classList.contains("hidden"), false);
  server.trips[0].is_shared = 1;
  await openApp();
  assert.equal(el("trip-rename-btn").classList.contains("hidden"), true);
});

test("a new flight cannot be saved without its departure date and time", async () => {
  el("add-flight-btn").dispatch("click");
  for (const id of ["flight-dep-time", "flight-arr-time"]) assert.notEqual(el(id).disabled, true, `${id} is locked`);
  el("flight-number").value = "LH1";
  el("flight-lookup-date").value = "2999-02-03";
  el("flight-dep-time").value = "";
  el("flight-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, []);
  assert.match(el("flight-lookup-status").textContent, /departure date and time/);
  el("flight-dep-time").value = "2999-02-03T10:00";
  el("flight-form").dispatch("submit");
  await settle();
  assert.deepEqual(server.requests, ["POST /trips/t1/flights"]);
});
