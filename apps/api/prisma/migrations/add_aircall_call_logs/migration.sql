-- Aircall call logs with recording consent. Additive only, safe to apply on a live database.

DO $$ BEGIN
  CREATE TYPE board_schema."CallConsent" AS ENUM ('GRANTED', 'DECLINED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE board_schema."CallLogStatus" AS ENUM ('PENDING', 'SAVED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS board_schema."CallLog" (
  "id"             TEXT NOT NULL,
  "createdAt"      TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMPTZ(3) NOT NULL,
  "aircallCallId"  BIGINT NOT NULL,
  "consent"        board_schema."CallConsent" NOT NULL,
  "status"         board_schema."CallLogStatus" NOT NULL DEFAULT 'PENDING',
  "decidedBy"      TEXT NOT NULL,
  "direction"      TEXT,
  "durationSec"    INTEGER,
  "answered"       BOOLEAN,
  "recordingKey"   TEXT,
  "recordId"       TEXT NOT NULL,
  "activityId"     TEXT,
  "organizationId" TEXT NOT NULL,
  CONSTRAINT "CallLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CallLog_activityId_key"
  ON board_schema."CallLog" ("activityId");

CREATE UNIQUE INDEX IF NOT EXISTS "CallLog_organizationId_aircallCallId_key"
  ON board_schema."CallLog" ("organizationId", "aircallCallId");

CREATE INDEX IF NOT EXISTS "CallLog_recordId_idx"
  ON board_schema."CallLog" ("recordId");

ALTER TABLE board_schema."CallLog"
  ADD CONSTRAINT "CallLog_recordId_fkey" FOREIGN KEY ("recordId")
  REFERENCES board_schema."Board" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE board_schema."CallLog"
  ADD CONSTRAINT "CallLog_activityId_fkey" FOREIGN KEY ("activityId")
  REFERENCES board_schema."Activity" ("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE board_schema."CallLog"
  ADD CONSTRAINT "CallLog_organizationId_fkey" FOREIGN KEY ("organizationId")
  REFERENCES auth_schema."Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
