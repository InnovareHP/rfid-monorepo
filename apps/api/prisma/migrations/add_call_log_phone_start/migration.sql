-- Calls started from a phone through Aircall's API: the Aircall call id is
-- resolved later by the job, and the agent answers the prompt after the call.

ALTER TABLE board_schema."CallLog" ALTER COLUMN "aircallCallId" DROP NOT NULL;
ALTER TABLE board_schema."CallLog" ADD COLUMN IF NOT EXISTS "decidedAt" TIMESTAMPTZ(3);
ALTER TABLE board_schema."CallLog" ADD COLUMN IF NOT EXISTS "phone" TEXT;

-- Rows logged before this change were all decided from the desktop prompt.
UPDATE board_schema."CallLog" SET "decidedAt" = "createdAt" WHERE "decidedAt" IS NULL;
