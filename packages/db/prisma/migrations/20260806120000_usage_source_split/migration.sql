-- Existing rows predate this split and have no reliable origin signal;
-- defaulted to 'app' as a documented judgment call, not a derivation.
ALTER TABLE "mood_checkin" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'app';
ALTER TABLE "technique_usage" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'app';
