import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_PREFS, isShown, layoutColumns, moveColumn, parsePrefs, setShown, togglePin } from "./menu-columns.ts";

const data = { hasStation: false, hasTax: false, hasPhoto: false, oneCategory: false, canManage: true };

test("columns every dish leaves empty are hidden until someone shows them", () => {
  const ids = layoutColumns(DEFAULT_PREFS, data).map((c) => c.id);
  assert.deepEqual(ids, ["name", "category", "price", "sale"]);
  const shown = setShown(DEFAULT_PREFS, "tax", true);
  assert.ok(isShown("tax", shown, data));
});

test("a column someone hid stays hidden even when it has data", () => {
  const prefs = setShown(DEFAULT_PREFS, "station", false);
  assert.equal(isShown("station", prefs, { ...data, hasStation: true }), false);
});

test("the item name cannot be hidden", () => {
  const prefs = setShown(DEFAULT_PREFS, "name", false);
  assert.ok(isShown("name", prefs, data));
});

test("the category column hides by default once one category is picked", () => {
  assert.equal(isShown("category", DEFAULT_PREFS, { ...data, oneCategory: true }), false);
});

test("view-only staff get no on sale column", () => {
  const prefs = setShown(DEFAULT_PREFS, "sale", true);
  assert.equal(isShown("sale", prefs, { ...data, canManage: false }), false);
});

test("pinned columns come first with growing left offsets", () => {
  const prefs = togglePin(DEFAULT_PREFS, "price");
  const cols = layoutColumns(prefs, data);
  assert.deepEqual(cols.slice(0, 2).map((c) => [c.id, c.left]), [["name", 0], ["price", 280]]);
  assert.equal(cols[2].left, undefined);
});

test("moving a column swaps it with its neighbour and stops at the ends", () => {
  const up = moveColumn(DEFAULT_PREFS, "price", -1);
  assert.deepEqual(up.order.slice(3, 5), ["price", "station"]);
  assert.equal(moveColumn(DEFAULT_PREFS, "photo", -1), DEFAULT_PREFS);
});

test("saved prefs drop unknown columns and gain new ones", () => {
  const p = parsePrefs(JSON.stringify({ order: ["price", "bogus", "name"], visible: { tax: true, x: true }, pinned: ["price"] }));
  assert.deepEqual(p.order.slice(0, 2), ["price", "name"]);
  assert.equal(p.order.length, 7);
  assert.deepEqual(p.visible, { tax: true });
  assert.deepEqual(parsePrefs("not json"), DEFAULT_PREFS);
});
