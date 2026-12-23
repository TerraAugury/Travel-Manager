import test from "node:test";
import assert from "node:assert/strict";
import { copyClicked, drawRows } from "../src/rows.js";

test("Copy says whether it worked, then offers to copy again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const label = { textContent: "Copy", dataset: { copyLabel: "Copy" } };
  const button = { dataset: { copy: "DEF567" }, querySelector: () => label };
  const press = async (clipboard) => {
    Object.defineProperty(globalThis, "navigator", { value: { clipboard }, configurable: true });
    assert.equal(copyClicked({ closest: () => button }), true);
    await new Promise((resolve) => setImmediate(resolve));
    const said = label.textContent;
    t.mock.timers.tick(2000);
    return said;
  };
  let copied = "";
  assert.equal(await press({ writeText: async (value) => { copied = value; } }), "Copied");
  assert.equal(copied, "DEF567");
  assert.equal(label.textContent, "Copy");
  assert.equal(await press({ writeText: async () => { throw new Error("denied"); } }), "Could not copy");
  assert.equal(await press(undefined), "Could not copy");
  assert.equal(copyClicked({ closest: () => null }), false);
});

test("a redraw keeps the focus on the same control of the same row", (t) => {
  let focused = "";
  const draw = (...names) => names.map((name) => {
    const row = { dataset: { row: name }, open: true };
    const controls = ["summary", "copy"].map((control) => ({ id: "", closest: () => row, focus: () => { focused = `${name} ${control}`; } }));
    row.querySelectorAll = () => controls;
    return row;
  });
  let rows = draw("a", "b");
  const list = { contains: () => true, querySelectorAll: () => rows, set innerHTML(_) { rows = draw("new", "a", "b"); } };
  globalThis.document = { activeElement: rows[1].querySelectorAll()[1] };
  t.after(() => { delete globalThis.document; });
  drawRows(list, "");
  assert.equal(focused, "b copy");
});

test("a redraw keeps the rows open that were open", () => {
  const row = (name, open) => ({ dataset: { row: name }, open });
  const before = [row("flight a", true), row("flight b", false)];
  const after = [row("flight b", false), row("flight a", false), row("flight c", false)];
  let rows = before;
  drawRows({
    querySelectorAll: (selector) => (selector === "details[open]" ? rows.filter(({ open }) => open) : rows),
    set innerHTML(html) { rows = after; }
  }, "new");
  assert.deepEqual(after.filter(({ open }) => open).map(({ dataset }) => dataset.row), ["flight a"]);
});
