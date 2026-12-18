import assert from "node:assert/strict";
import { test } from "node:test";
import { buildUpiUri, upiAppLinks } from "./upi.ts";

test("only INR bills can generate a UPI payment request", () => {
  const opts = { vpa: "cafe@upi", amount: 12.5 };
  assert.equal(buildUpiUri({ ...opts, currency: "BRL" }), null);
  assert.match(buildUpiUri({ ...opts, currency: "INR" }) ?? "", /am=12.50&cu=INR/);
});

test("the payee id keeps a literal @ and no transaction reference is sent", () => {
  const uri = buildUpiUri({
    currency: "INR",
    vpa: "BHARATPE09O9L1D8S2G88054@yesbankltd",
    name: "SYED HASIM HYDER",
    amount: 300,
    note: "Order ABC123",
    ref: "cmabc123456789",
  }) ?? "";
  assert.equal(
    uri,
    "upi://pay?pa=BHARATPE09O9L1D8S2G88054@yesbankltd&pn=SYED%20HASIM%20HYDER&am=300.00&cu=INR&tn=Order%20ABC123",
  );
  assert.ok(!uri.includes("tr="));
});

test("app links reuse the same payment details with each app's scheme", () => {
  const uri = buildUpiUri({ currency: "INR", vpa: "cafe@okaxis", amount: 40, note: "Order 7" }) ?? "";
  const links = upiAppLinks(uri);
  assert.deepEqual(links.map((l) => l.id), ["gpay", "phonepe", "paytm"]);
  assert.equal(links[0].href, "gpay://upi/pay?pa=cafe@okaxis&am=40.00&cu=INR&tn=Order%207");
  assert.ok(links[1].href.startsWith("phonepe://pay?pa=cafe@okaxis&"));
  assert.deepEqual(upiAppLinks("https://example.com/?a=1"), []);
});
