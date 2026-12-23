// The icon on a phone's home screen: iPhones also look for /apple-touch-icon.png by themselves.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = (path) => readFileSync(new URL(`..${path}`, import.meta.url));
const pngSize = (path) => { const png = file(path); assert.equal(png.toString("latin1", 1, 4), "PNG", path); return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`; };

test("the page names an icon of the size it says", () => {
  const [, sizes, href] = file("/index.html").toString().match(/<link rel="apple-touch-icon" sizes="([^"]+)" href="([^"?]+)/);
  assert.deepEqual([href, sizes, pngSize(href)], ["/apple-touch-icon.png", "180x180", "180x180"]);
});

test("so does the manifest, and one is large enough for Android", () => {
  const { icons } = JSON.parse(file("/manifest.json"));
  assert.deepEqual(icons.map(({ src }) => pngSize(src)), icons.map(({ sizes }) => sizes));
  assert.ok(icons.some(({ sizes }) => sizes === "512x512"));
});
