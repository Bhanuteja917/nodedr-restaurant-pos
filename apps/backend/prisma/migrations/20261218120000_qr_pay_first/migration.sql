-- Counter QR pay-first: the guest pays by UPI before the kitchen gets the order.
ALTER TABLE "branches" ADD COLUMN "qrPayFirst" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "orders" ADD COLUMN "guestPaymentClaimedAt" TIMESTAMP(3),
  ADD COLUMN "guestPaymentRef" TEXT;
