-- Phone QR ordering modes: one counter QR for the shop, and/or per-table QRs.
ALTER TABLE "branches" ADD COLUMN "qrCounterEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "qrTableEnabled" BOOLEAN NOT NULL DEFAULT true;
