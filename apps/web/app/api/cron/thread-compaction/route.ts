import { after } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import {
  listThreadsNeedingCompaction,
  saveThreadCompaction,
  type ThreadNeedingCompaction,
} from "@repo/db/queries";
import { generateThreadCompaction } from "@repo/ai/summaries";

// One `runGenerateObject` (summary feature) per thread, times up to
// BATCH_SIZE threads per pass. Mirrors the summaries drain next door.
export const maxDuration = 300;

/** Threads loaded per pass. Each successful pass advances that thread's
 * watermark, so it drops out of the query and the loop drains the backlog. */
const BATCH_SIZE = 20;

/** Stop starting new threads once this much of maxDuration is spent, leaving
 * headroom for the in-flight call to finish. Anything still pending is picked
 * up by the next daily run. */
const TIME_BUDGET_MS = 240_000;

/** Only compact a conversation untouched for this long, so a thread mid-turn
 * isn't summarized underneath itself (its next message would only make the
 * recap stale again). */
const SETTLE_MINUTES = 30;

/**
 * Folds a thread's older history into its rolling recap.
 *
 * This is what makes the bounded history window in `executeChatTurn`
 * survivable: a turn only sends recent messages, and everything past that
 * would simply be forgotten if nothing wrote it down. Deliberately a cron
 * rather than the `save_conversation_summary` chat tool — a recap the model
 * has to remember to ask for is a recap that isn't there on the turn that
 * needed it.
 */
async function compactThread(thread: ThreadNeedingCompaction): Promise<"saved" | "empty" | "failed"> {
  try {
    // `generateThreadCompaction` speaks in terms of a User.id (it resolves to
    // profileId internally, like every metered call), but a thread due for
    // compaction is only known by its profileId here — same lookup the
    // summaries cron does for the same reason.
    const owner = await prisma.user.findFirst({
      where: { profileId: thread.profileId },
      select: { id: true },
    });
    if (!owner) {
      console.error("[cron/thread-compaction] no user found for profile", thread.profileId);
      return "failed";
    }

    const summary = await generateThreadCompaction({
      userId: owner.id,
      messages: thread.messages,
      previousSummary: thread.previousSummary,
      defer: (task) => after(task),
    });
    // Nothing summarizable in this stretch (e.g. only tool calls) — leave the
    // watermark where it is rather than storing an empty recap.
    if (!summary) return "empty";

    const throughMessageId = thread.messages.at(-1)?.id;
    if (!throughMessageId) return "empty";

    await saveThreadCompaction({
      threadId: thread.id,
      summary,
      throughMessageId,
      messageCount: thread.messages.length,
    });

    return "saved";
  } catch (err) {
    // An out-of-credits user's thread throws in reserveCredits — skip it, and
    // it compacts on a later run if they top up. Nothing here is load-bearing
    // enough to fail the drain over.
    console.error("[cron/thread-compaction] failed to compact thread", thread.id, err);
    return "failed";
  }
}

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never read as "no auth
  // required" — every request is rejected until it's configured.
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  let processed = 0;
  let saved = 0;
  let empty = 0;
  let failed = 0;
  let exhaustedBudget = false;

  // A thread that fails (or had nothing summarizable) still matches the
  // needing-compaction query, since its watermark didn't move. Track them so
  // one bad thread can't be re-selected forever inside this run; the next
  // daily run retries it fresh.
  const handled = new Set<string>();

  while (Date.now() - started < TIME_BUDGET_MS) {
    const settledBefore = new Date(Date.now() - SETTLE_MINUTES * 60_000);
    const threads = (await listThreadsNeedingCompaction(BATCH_SIZE, settledBefore)).filter(
      (t) => !handled.has(t.id),
    );
    if (threads.length === 0) break;

    for (const thread of threads) {
      if (Date.now() - started >= TIME_BUDGET_MS) {
        exhaustedBudget = true;
        break;
      }
      processed += 1;
      const outcome = await compactThread(thread);
      if (outcome === "saved") saved += 1;
      else if (outcome === "empty") {
        empty += 1;
        handled.add(thread.id);
      } else {
        failed += 1;
        handled.add(thread.id);
      }
    }
    if (exhaustedBudget) break;
  }

  console.log(
    `[cron/thread-compaction] done processed=${processed} saved=${saved} empty=${empty} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ processed, saved, empty, failed, exhaustedBudget });
}
