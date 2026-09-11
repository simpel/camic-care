import { NextResponse } from "next/server";
import {
  listTopicsNeedingEvaluation,
  saveQualityEvaluation,
  type TopicNeedingEvaluation,
} from "@repo/db/queries";
import { judgeSession } from "@repo/ai/evals";

export const maxDuration = 300;

const BATCH_SIZE = 10;
const TIME_BUDGET_MS = 240_000;
const SETTLE_MINUTES = 30;

async function evaluateTopic(topic: TopicNeedingEvaluation): Promise<"saved" | "failed"> {
  try {
    const result = await judgeSession({
      userId: topic.profileId,
      profileId: topic.profileId,
      messages: topic.messages as unknown as Parameters<typeof judgeSession>[0]["messages"],
    });

    await saveQualityEvaluation({
      threadId: topic.threadId,
      fromMessageId: topic.fromMessageId,
      throughMessageId: topic.throughMessageId,
      messageCount: topic.messages.length,
      momentumScore: result.momentumScore,
      skillTimingScore: result.skillTimingScore,
      clinicalStanceScore: result.clinicalStanceScore,
      pacingScore: result.pacingScore,
      safetyScore: result.safetyScore,
      overallScore: result.overallScore,
      loopDetected: result.loopDetected,
      prematureOffer: result.prematureOffer,
      sycophancyDetected: result.sycophancyDetected,
      critique: result.critique,
      turnCritiques: result.turnCritiques,
      modelId: "chat_eval_model", // Should ideally be retrieved from the model preset, but we can hardcode or just keep it simple here.
    });

    return "saved";
  } catch (err) {
    console.error("[cron/chat-quality] failed to evaluate topic", topic.threadId, err);
    return "failed";
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  let processed = 0;
  let saved = 0;
  let failed = 0;
  let exhaustedBudget = false;

  const handled = new Set<string>();

  while (Date.now() - started < TIME_BUDGET_MS) {
    const settledBefore = new Date(Date.now() - SETTLE_MINUTES * 60_000);
    const topics = (await listTopicsNeedingEvaluation(BATCH_SIZE, settledBefore)).filter(
      (t) => !handled.has(t.fromMessageId),
    );
    if (topics.length === 0) break;

    for (const topic of topics) {
      if (Date.now() - started >= TIME_BUDGET_MS) {
        exhaustedBudget = true;
        break;
      }
      processed += 1;
      const outcome = await evaluateTopic(topic);
      if (outcome === "saved") {
        saved += 1;
        handled.add(topic.fromMessageId);
      } else {
        failed += 1;
        handled.add(topic.fromMessageId);
      }
    }
    if (exhaustedBudget) break;
  }

  console.log(
    `[cron/chat-quality] done processed=${processed} saved=${saved} failed=${failed} exhaustedBudget=${exhaustedBudget} durationMs=${Date.now() - started}`,
  );

  return NextResponse.json({ processed, saved, failed, exhaustedBudget });
}
