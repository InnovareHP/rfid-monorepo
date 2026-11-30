-- Aircall member linking. Additive only, safe to apply on a live database.

CREATE TABLE IF NOT EXISTS auth_schema."AircallUserLink" (
  "id"             TEXT NOT NULL,
  "createdAt"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "aircallUserId"  INTEGER NOT NULL,
  "userId"         TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  CONSTRAINT "AircallUserLink_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AircallUserLink_organizationId_userId_key"
  ON auth_schema."AircallUserLink" ("organizationId", "userId");

CREATE UNIQUE INDEX IF NOT EXISTS "AircallUserLink_organizationId_aircallUserId_key"
  ON auth_schema."AircallUserLink" ("organizationId", "aircallUserId");

ALTER TABLE auth_schema."AircallUserLink"
  ADD CONSTRAINT "AircallUserLink_userId_fkey" FOREIGN KEY ("userId")
  REFERENCES auth_schema."User" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE auth_schema."AircallUserLink"
  ADD CONSTRAINT "AircallUserLink_organizationId_fkey" FOREIGN KEY ("organizationId")
  REFERENCES auth_schema."Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
