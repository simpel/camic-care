import { after } from "next/server";
import { NextResponse } from "next/server";
import { prisma } from "@repo/db";
import {
  listThreadsNeedingSummary,
  saveThreadSummary,
  type ThreadNeedingSummary,
} from "@repo/db/queries";
import { generateThreadSummary } from "@repo/ai/summaries";
import {
  extractIntakeUpdatesFromSession,
  refreshFormulationIfStale,
} from "@repo/ai/intake";

// One `runGenerateObject` (summary feature) per thread, times up to
// BATCH_SIZE threads per pass, fits comfortably inside the serverless
// budget. Mirrors the reports drain.
export const maxDuration = 300;

/** Threads loaded per pass. The route re-queries each pass, so successfully
 * summarized threads (now linked) drop out and the loop drains the backlog.
 * Hit once a day (see /vercel.json), a single invocation keeps draining pass
 * after pass until the backlog is empty or the time budget runs out — it
 * can't lean on frequent re-ticks. */
const BATCH_SIZE = 20;

/** Stop starting new threads once this much of maxDuration is spent, leaving
 * headroom for the in-flight summarization to finish. Anything still pending
 * after the budget is picked up by the next daily run. */
const TIME_BUDGET_MS = 240_000;

/** Only summarize conversations untouched for this long, so an in-progress
 * chat isn't summarized mid-stream (its next turn would restart the clock). */
const SETTLE_MINUTES = 30;

async function summarizeThread(thread: ThreadNeedingSummary): Promise<"saved" | "empty" | "failed"> {
  try {
    // generateThreadSummary/saveThreadSummary still speak in terms of a
    // User.id (they resolve to profileId internally, same as every other
    // query-layer function) — but a thread needing summarization is only
    // known by its profileId here, so look up any User hanging off that
    // Profile to use as the representative id.
    const owner = await prisma.user.findFirst({
      where: { profileId: thread.profileId },
      select: { id: true },
    });
    if (!owner) {
      console.error("[cron/summaries] no user found for profile", thread.profileId);
      return "failed";
    }

    const result = await generateThreadSummary({
      userId: owner.id,
      messages: thread.messages,
      defer: (task) => after(task),
    });
    // No summarizable text (e.g. only tool calls) — leave it unlinked, but
    // report "empty" so the drain doesn't count it as a real save.
    if (!result) return "empty";

    await saveThreadSummary(owner.id, thread.id, {
      title: result.title,
      summary: result.summary,
    });

    after(async () => {
      await extractIntakeUpdatesFromSession({
        userId: owner.id,
        sessionTitle: result.title,
        sessionSummary: result.summary,
      });
      await refreshFormulationIfStale({ userId: owner.id });
    });

    return "saved";
  } catch (err) {
    // A churned (now-free / out-of-tokens) user's thread throws in
    // assertLlmAllowed — skip it; it'll summarize if they resubscribe.
    console.error("[cron/summaries] failed to summarize thread", thread.id, err);
    return "failed";
  }
}

export async function GET(request: Request) {
  // Fail closed: an unset/empty CRON_SECRET must never be treated as "no
  // auth required" — every request is rejected until it's configured.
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

  // A thread that fails (or has no text) keeps matching the needing-summary
  // query, so track handled-but-unsaved ids to avoid re-selecting them in a
  // later pass this run — the next daily run retries them fresh.
  const handled = new Set<string>();

  while (Date.now() - started < TIME_BUDGET_MS) {
    const settledBefore = new Date(Date.now() - SETTLE_MINUTES * 60_000);
    const threads = (await listThreadsNeedingSummary(BATCH_SIZE, settledBefore)).filter(
      (t) => !handled.has(t.id),
    );
    if (threads.length === 0) break;

    for (const thread of threads) {
      if (Date.now() - started >= TIME_BUDGET_MS) {
        exhaustedBudget = true;
        break;
      }
      processed += 1;
      const outcome = await summarizeThread(thread);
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
    `[cron/summaries] done processed=${processed} saved=${saved} empty=${empty} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ processed, saved, empty, failed, exhaustedBudget });
}
