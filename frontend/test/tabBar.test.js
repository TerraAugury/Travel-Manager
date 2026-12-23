import test from "node:test";
import assert from "node:assert/strict";
import { el, pressTab, tabs } from "./fakeApp.js";
import { signedInDevice } from "./fakeDevice.js";

test("pressing a tab shows its screen and marks only that tab as the current page", async () => {
  await signedInDevice();
  const [trips, today] = tabs;
  const current = () => tabs.filter((tab) => tab.getAttribute("aria-current") === "page");
  await pressTab(today);
  assert.deepEqual(current(), [today]);
  assert.equal(el("screen-today").classList.contains("active-screen"), true);
  await pressTab(trips);
  assert.deepEqual(current(), [trips]);
});
