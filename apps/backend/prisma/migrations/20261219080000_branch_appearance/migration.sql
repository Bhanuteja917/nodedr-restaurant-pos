-- Settings > Appearance: app theme, saved custom themes and options. Null = the default Clean light theme.
ALTER TABLE "branches" ADD COLUMN "appearance" JSONB;
