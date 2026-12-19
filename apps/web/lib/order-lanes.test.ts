import assert from "node:assert/strict";
import { test } from "node:test";
import { laneOf } from "./order-lanes.ts";

const base = { acceptance: "NOT_REQUIRED" };

test("an online order waiting for staff is in the accept lane", () => {
  assert.equal(laneOf({ ...base, acceptance: "PENDING", kots: [{ status: "NEW" }] }), "accept");
});

test("an order held for payment is in the paying lane", () => {
  assert.equal(laneOf({ ...base, heldForPayment: true }), "paying");
  assert.equal(laneOf({ ...base, kitchenHeldUntilPaid: true }), "paying");
});

test("an order is ready only when every ticket still in the kitchen is ready", () => {
  assert.equal(laneOf({ ...base, kots: [{ status: "READY" }, { status: "SERVED" }] }), "ready");
  assert.equal(laneOf({ ...base, kots: [{ status: "READY" }, { status: "PREPARING" }] }), "cooking");
});

test("an order with nothing left in the kitchen waits for payment", () => {
  assert.equal(laneOf({ ...base, kots: [{ status: "SERVED" }] }), "unpaid");
  assert.equal(laneOf({ ...base }), "unpaid");
});
