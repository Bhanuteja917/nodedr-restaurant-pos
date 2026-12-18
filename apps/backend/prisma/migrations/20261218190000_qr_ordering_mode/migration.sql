-- Which customer QR codes take phone orders: one shop-wide QR, table cards, or both.
-- BOTH keeps what was live before this setting existed.
ALTER TABLE "branches" ADD COLUMN "qrOrderingMode" TEXT NOT NULL DEFAULT 'BOTH';
