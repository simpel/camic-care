import { NextResponse } from "next/server";
import { embedStaleCues } from "@repo/ai/technique-embedding";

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
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no auth
  // required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { embedded, skipped, failed } = await embedStaleCues();
  console.log(
    `[cron/cue-embeddings] done embedded=${embedded} skipped=${skipped} failed=${failed}`,
  );

  return NextResponse.json({ embedded, skipped, failed });
}
