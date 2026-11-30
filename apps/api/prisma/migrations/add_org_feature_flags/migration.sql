-- Per-organization feature flags for limited features such as Aircall, plus the
-- admin action that records a flag change. Additive only.

ALTER TABLE auth_schema."Organization"
  ADD COLUMN IF NOT EXISTS "featureFlags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TYPE auth_schema."AdminAction" ADD VALUE IF NOT EXISTS 'SET_FEATURE_FLAG';
