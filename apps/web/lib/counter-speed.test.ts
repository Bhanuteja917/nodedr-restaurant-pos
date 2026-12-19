import assert from "node:assert/strict";
import test from "node:test";
import { bumpTally, parseTally, popularFirst, quickCodes, quickPick } from "./counter-speed.ts";

const items = [
  { id: "a", name: "Idli (3 pc)", isActive: true },
  { id: "old", name: "Old dish", isActive: false },
  { id: "b", name: "Masala Dosa", isActive: true },
  { id: "c", name: "Plain Dosa", isActive: true },
  { id: "d", name: "Vada Pav", isActive: true },
];

test("item numbers skip items not on sale", () => {
  const codes = quickCodes(items);
  assert.equal(codes.get("a"), 1);
  assert.equal(codes.get("old"), undefined);
  assert.equal(codes.get("b"), 2);
  assert.equal(codes.get("d"), 4);
});

test("most sold first, menu order for the rest", () => {
  const tally = bumpTally(bumpTally(bumpTally({}, "d"), "d"), "c");
  assert.deepEqual(popularFirst(items, tally, 3).map((i) => i.id), ["d", "c", "a"]);
  assert.deepEqual(popularFirst(items, {}, 2).map((i) => i.id), ["a", "b"]);
});

test("Enter picks by number, number with quantity, or name", () => {
  const codes = quickCodes(items);
  assert.equal(quickPick(items, codes, "3")?.item.id, "c");
  assert.deepEqual(quickPick(items, codes, "3*2"), { item: items[3], quantity: 2 });
  assert.equal(quickPick(items, codes, "4 x 3")?.quantity, 3);
  assert.equal(quickPick(items, codes, "dosa")?.item.id, "b");
  assert.equal(quickPick(items, codes, "plain")?.item.id, "c");
  assert.equal(quickPick(items, codes, "99"), null);
  assert.equal(quickPick(items, codes, "old"), null);
  assert.equal(quickPick(items, codes, ""), null);
});

test("a broken saved tally reads as empty", () => {
  assert.deepEqual(parseTally("{bad"), {});
  assert.deepEqual(parseTally('{"a":2,"b":"x","c":-1}'), { a: 2 });
});
