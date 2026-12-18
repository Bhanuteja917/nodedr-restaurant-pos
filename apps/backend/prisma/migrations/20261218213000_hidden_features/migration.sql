-- Feature keys a branch hides from staff menus (display only); empty = all shown.
ALTER TABLE "branches" ADD COLUMN "hiddenFeatures" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
