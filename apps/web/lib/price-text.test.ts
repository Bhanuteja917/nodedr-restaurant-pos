import assert from "node:assert/strict";
import { test } from "node:test";
import { wholeAmount } from "./price-text.ts";

test("whole amounts lose their zero decimals", () => {
  assert.equal(wholeAmount("₹50.00"), "₹50");
  assert.equal(wholeAmount("₹1,250.00"), "₹1,250");
  assert.equal(wholeAmount("50,00 €"), "50 €");
});

test("amounts with paise or cents keep them", () => {
  assert.equal(wholeAmount("₹49.50"), "₹49.50");
  assert.equal(wholeAmount("₹1,000"), "₹1,000");
});
