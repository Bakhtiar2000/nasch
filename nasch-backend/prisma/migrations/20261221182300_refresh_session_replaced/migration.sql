-- Rename (no data loss): a rotated-away session records when it was replaced.
ALTER TABLE "refresh_sessions" RENAME COLUMN "retiredAt" TO "replacedAt";
