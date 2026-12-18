import assert from "node:assert/strict";
import { test } from "node:test";
import {
  COUNTER_QR_PRESET,
  FEATURE_KEYS,
  branchSettingsSchema,
  featureForHref,
  isFeatureHidden,
  isHrefVisible,
  normalizeHiddenFeatures,
} from "@nodedr-restaurant/types";

test("nothing hidden shows every page", () => {
  for (const href of ["/dashboard", "/tables", "/settings/webhooks", "/pos", "/settings"]) {
    assert.equal(isHrefVisible([], href), true);
    assert.equal(isHrefVisible(undefined, href), true);
  }
});

test("a hidden feature hides its page and sub-pages, nothing else", () => {
  assert.equal(isHrefVisible(["inventory"], "/inventory"), false);
  assert.equal(isHrefVisible(["inventory"], "/inventory/purchase-orders/1"), false);
  assert.equal(isHrefVisible(["inventory"], "/inventory?filter=low"), false);
  assert.equal(isHrefVisible(["inventory"], "/menu"), true);
  assert.equal(isHrefVisible(["settings.webhooks"], "/settings/webhooks"), false);
  assert.equal(isHrefVisible(["settings.webhooks"], "/settings"), true);
});

test("POS, Settings and the Features tab can never be hidden", () => {
  for (const href of ["/pos", "/settings", "/settings/features", "/settings/staff", "/settings/roles", "/settings/security"]) {
    assert.equal(featureForHref(href), undefined, href);
    assert.equal(isHrefVisible([...FEATURE_KEYS], href), true, href);
  }
});

test("hiding reservations also hides the reservation emails section", () => {
  assert.equal(isFeatureHidden(["reservations"], "settings.reservationEmails"), true);
  assert.equal(isFeatureHidden([], "settings.reservationEmails"), false);
});

test("saved keys are known, unique and in catalog order", () => {
  assert.deepEqual(normalizeHiddenFeatures(["team", "bogus", "inventory", "team"]), ["inventory", "team"]);
  const parsed = branchSettingsSchema.parse({ hiddenFeatures: ["marketing", "nope", "marketing"] });
  assert.deepEqual(parsed.hiddenFeatures, ["marketing"]);
});

test("the counter / QR preset keeps what a counter outlet runs on", () => {
  for (const key of COUNTER_QR_PRESET) assert.ok(FEATURE_KEYS.includes(key), key);
  for (const kept of ["dashboard", "orders", "tables", "menu", "kds", "reports", "settings.onlineOrders", "settings.printers"]) {
    assert.equal(COUNTER_QR_PRESET.includes(kept), false, kept);
  }
});
