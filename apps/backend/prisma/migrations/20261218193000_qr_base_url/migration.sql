-- Web address printed in customer QR codes; null = the dashboard's own address.
ALTER TABLE "branches" ADD COLUMN "qrBaseUrl" TEXT;
