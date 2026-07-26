-- Backfill: under the previous handler, the mere existence of a
-- stripe_webhook_event row meant "we returned 200 for this event" — the row
-- was written before the work ran and failures were swallowed. The new
-- handler reads completedAt IS NULL as "claimed but unfinished, safe to
-- retry", so leaving historical rows null would make an old redelivered
-- event look reprocessable. Stamp them as completed to preserve the old
-- meaning; only rows written from here on carry the finer-grained state.
UPDATE "stripe_webhook_event" SET "completedAt" = "processedAt" WHERE "completedAt" IS NULL;
