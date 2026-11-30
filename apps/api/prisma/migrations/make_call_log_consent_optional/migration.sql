-- Every call on a record is logged; a null consent means the agent skipped the
-- recording question, so the recording is neither saved nor deleted.

ALTER TABLE board_schema."CallLog" ALTER COLUMN "consent" DROP NOT NULL;
