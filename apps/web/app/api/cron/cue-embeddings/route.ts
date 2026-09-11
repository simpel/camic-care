import { NextResponse } from "next/server";
import { embedStaleCues } from "@repo/ai/technique-embedding";
import { requireCronAuth } from "@/lib/cron-auth";

/**
 * Embeds any `TechniqueCue` whose stored hash no longer matches its text.
 *
 * The safety net under the other two entry points, not a duplicate of them.
 * The preview build step only runs on preview deploys, and an admin's cue save
 * embeds best-effort — it deliberately swallows a Gateway failure so the save
 * itself still lands. Both leave the same footprint: a cue with no usable
 * vector, which max-over-cues simply never considers, so the symptom is search
 * quietly returning less than it should rather than an error anyone sees.
 *
 * Idempotent by construction: `embedStaleCues` compares each cue's hash before
 * spending a call, so a night where nothing changed costs one query and no
 * Gateway traffic.
 */
export async function GET(request: Request) {
  const unauthorized = requireCronAuth(request);
  if (unauthorized) return unauthorized;

  const { embedded, skipped, failed } = await embedStaleCues();
  console.log(
    `[cron/cue-embeddings] done embedded=${embedded} skipped=${skipped} failed=${failed}`,
  );

  return NextResponse.json({ embedded, skipped, failed });
}
