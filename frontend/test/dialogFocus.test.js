import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { el, tapOutside } from "./fakeApp.js";
import { signedInDevice } from "./fakeDevice.js";

beforeEach(signedInDevice);
afterEach(() => { delete window.matchMedia; });

for (const [device, fine, focused] of [["a mouse", true, "flight-number"], ["touch", false, "flight-overlay-dialog"]]) {
  test(`with ${device}, opening a form puts the focus on ${focused}`, async () => {
    window.matchMedia = (query) => ({ matches: query === "(pointer: fine)" && fine });
    el("add-flight-btn").dispatch("click");
    assert.equal(document.activeElement, el(focused));
    await tapOutside();
  });
}

test("every dialog has an accessible name and can take the focus", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const html = read("../index.html") + read("../src/formDialogs.js");
  const dialogs = html.match(/<[^>]*role="dialog"[^>]*>/g);
  assert.equal(dialogs.length, 6);
  for (const dialog of dialogs) {
    const labelledBy = /aria-labelledby="([^"]+)"/.exec(dialog)?.[1];
    assert.ok(labelledBy ? html.includes(`id="${labelledBy}"`) : /aria-label="[^"]+"/.test(dialog), dialog);
    assert.match(dialog, /tabindex="-1"/);
  }
});
