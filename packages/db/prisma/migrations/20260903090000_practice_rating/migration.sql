-- The pre/post distress reading on a practice session — the first measure in
-- the product of whether a technique helped, as distinct from whether someone
-- tapped it. Today the session prompt asks "how are you feeling now compared to
-- when you started" and the answer is folded into outcomeSummary as prose, so
-- the question is already being asked; this captures it as a number.
--
-- Deliberately a new table rather than more mood_checkin rows. A pre-session
-- reading is taken at the moment someone is most distressed, because that is
-- why they opened a session, so these would drag the check-in trend down
-- exactly on the days people use the product — and computeEarlyWarning compares
-- a trailing 7-day mean against the prior 7 at a threshold of 1.0, so it would
-- fire hardest for the most engaged users. The check-in email would stop too:
-- its cron skips anyone who already has a check-in in the period.
--
-- distress is 0-10 where HIGHER IS WORSE, following the SUDS convention the
-- exercise widgets already use — the opposite direction to mood_checkin.rating
-- (1-10, higher is better). The two meet in exactly one function, relief(), and
-- nowhere else.
--
-- Two constraints Prisma cannot express, both guarding the same mistake. A
-- declined reading must never be stored as a zero, because zero on this scale
-- means complete relief — the most positive reading possible — and a reward
-- term trained on that would be learning the inverse of what happened.

CREATE TYPE "RatingPhase" AS ENUM ('pre', 'post');

CREATE TABLE "practice_rating" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "phase" "RatingPhase" NOT NULL,
    "distress" INTEGER,
    "skipped" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_rating_pkey" PRIMARY KEY ("id")
);

-- One reading per phase per session. Makes the write idempotent: a session
-- asking twice (a resumed thread, a retried tool call) updates rather than
-- stacking a second row that would silently halve every average over it.
CREATE UNIQUE INDEX "practice_rating_threadId_phase_key" ON "practice_rating"("threadId", "phase");

-- Per-profile history, newest-first — what the insights and the reward window
-- read. The technique is not duplicated onto this row; chat_thread."techniqueId"
-- is the one source of truth for it and is already indexed for the join.
CREATE INDEX "practice_rating_profileId_createdAt_idx" ON "practice_rating"("profileId", "createdAt");

ALTER TABLE "practice_rating" ADD CONSTRAINT "practice_rating_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "practice_rating" ADD CONSTRAINT "practice_rating_threadId_fkey"
    FOREIGN KEY ("threadId") REFERENCES "chat_thread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "practice_rating" ADD CONSTRAINT "practice_rating_distress_range"
    CHECK ("distress" IS NULL OR ("distress" >= 0 AND "distress" <= 10));

ALTER TABLE "practice_rating" ADD CONSTRAINT "practice_rating_skipped_xor_distress"
    CHECK (("skipped" AND "distress" IS NULL) OR (NOT "skipped" AND "distress" IS NOT NULL));
