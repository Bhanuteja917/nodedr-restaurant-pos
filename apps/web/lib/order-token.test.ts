import assert from "node:assert/strict";
import { test } from "node:test";
import { minutesSince, orderToken } from "./order-token.ts";

test("the token is the daily sequence without its leading zeros", () => {
  assert.equal(orderToken("20261219-0043"), "43");
  assert.equal(orderToken("20261219-1204"), "1204");
});

test("an order number in another format is shown whole", () => {
  assert.equal(orderToken("WEB-77"), "WEB-77");
});

test("minutes since never goes below zero", () => {
  const now = Date.parse("2026-12-19T10:10:00Z");
  assert.equal(minutesSince("2026-12-19T10:00:30Z", now), 9);
  assert.equal(minutesSince("2026-12-19T10:20:00Z", now), 0);
});

test("long waits read in hours, then days", async () => {
  const { ageUnit } = await import("./order-token.ts");
  assert.deepEqual(ageUnit(9), { unit: "min", value: 9 });
  assert.deepEqual(ageUnit(1018), { unit: "h", value: 16 });
  assert.deepEqual(ageUnit(3000), { unit: "d", value: 2 });
});
