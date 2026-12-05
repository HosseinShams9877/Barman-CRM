ALTER TABLE "users"
  ADD COLUMN "access_scopes" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "feature_overrides" JSONB;

ALTER TABLE "roles" ADD COLUMN "panel_features" JSONB;
