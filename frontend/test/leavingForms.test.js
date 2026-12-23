import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { alerts, answerNo, answerYes, el, pressCard, pressEscape, question, server, settle, tapOutside } from "./fakeApp.js";
import { net, openApp, release, signedInDevice, signInFormShown } from "./fakeDevice.js";

beforeEach(async () => { alerts.length = 0; await signedInDevice(); });

const HOTEL = { id: "h1", hotel_name: "Alpina", check_in_date: "2999-02-01", check_out_date: "2999-02-05", pax_count: 2, payment_type: "pay_at_hotel", passenger_names: ["Alice"] };
async function withHotel() {
  server.trips[0].hotels = [{ ...HOTEL }];
  await openApp();
}

const isOpen = (id) => el(id).getAttribute("aria-hidden") === "false";

for (const [name, leave] of [["Tapping outside", tapOutside], ["Escape", pressEscape]]) {
  test(`${name} closes a form nothing was typed in`, async () => {
    el("add-hotel-btn").dispatch("click");
    await leave();
    assert.equal(question(), "");
    assert.equal(isOpen("hotel-overlay"), false);
  });

  test(`${name} asks before discarding what was typed`, async () => {
    await withHotel();
    pressCard("edit-hotel", "h1");
    el("hotel-name").value = "Half typed";
    await leave();
    assert.match(question(), /not been saved/);
    await answerNo();
    assert.equal(isOpen("hotel-overlay"), true);
    assert.equal(el("hotel-name").value, "Half typed");
    await leave();
    await answerYes();
    assert.equal(isOpen("hotel-overlay"), false);
  });
}

test("Escape in the discard question keeps the form", async () => {
  el("add-hotel-btn").dispatch("click");
  el("hotel-name").value = "Typed just now";
  await pressEscape();
  assert.match(question(), /not been saved/);
  await pressEscape();
  assert.equal(question(), "");
  assert.equal(isOpen("hotel-overlay"), true);
});

test("the discard question closes when the form it is about has been saved", async () => {
  await withHotel();
  pressCard("edit-hotel", "h1");
  el("hotel-name").value = "Typed and saved";
  net.hold = "/trips/t1/hotels/h1";
  el("hotel-form").dispatch("submit");
  await settle();
  await pressEscape();
  assert.match(question(), /not been saved/);
  await release();
  assert.equal(question(), "");
  assert.equal(isOpen("hotel-overlay"), false);
  assert.notEqual(document.body.style.overflow, "hidden");
});

test("a question that is open when the session ends does not stay over the sign-in form", async () => {
  el("add-hotel-btn").dispatch("click");
  el("hotel-name").value = "Typed before the session ended";
  net.hold = "/trips/t1/hotels";
  net.session = false;
  el("hotel-form").dispatch("submit");
  await settle();
  await pressEscape();
  assert.match(question(), /not been saved/);
  await release();
  assert.equal(signInFormShown(), true);
  assert.equal(question(), "");
  assert.notEqual(document.body.style.overflow, "hidden");
});
