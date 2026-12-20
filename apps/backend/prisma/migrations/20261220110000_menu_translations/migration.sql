-- Names in other languages for menu categories, dishes and options: {"hi": {"name": "…", "description": "…"}}.
-- Empty by default, so every screen keeps showing the names already typed until a translation is added.
ALTER TABLE "menu_categories" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "menu_items" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "modifier_groups" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "modifiers" ADD COLUMN "translations" JSONB NOT NULL DEFAULT '{}';
