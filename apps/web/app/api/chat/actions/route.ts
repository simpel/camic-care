import { NextResponse } from "next/server";
import {
  MAX_MOOD_RATING,
  MAX_UNIFIED_SESSIONS,
  MIN_MOOD_RATING,
  appendMainThreadAction,
  listGoals,
  listUnifiedSessions,
} from "@repo/db/queries";
import { getCachedInsightWithMeta } from "@repo/ai/insights";
import { checkAppAccess } from "@/lib/require-app-access";

/**
 * Runs a quick action — the "Check in" / "Gain insights" / "Goals" cards on
 * `/` and in the composer row, plus the header nav's Sessions/Insights links
 * — and records it in the main thread.
 *
 * These deliberately skip the model: the answer is a database read the app
 * can do itself, and routing it through a chat turn spends a model call to
 * have the model reach for a tool the user already named by tapping it. What
 * they *didn't* do until now is persist. Each card was appended to React
 * state and gone on the next reload, so the main thread couldn't answer what
 * had actually happened in it, and a card tapped on `/` had no row to carry
 * a new-topic boundary. `appendMainThreadAction` is that row.
 *
 * One POST rather than the three `quick-actions/*` GET routes it replaces,
 * for two reasons beyond the round trip it saves. The tool's output is
 * resolved here and never accepted from the client — it's persisted and read
 * back by later turns, so "the client tells us what its card said" is not a
 * shape worth having. And the toolType→data mapping now lives in one place
 * instead of one route per action.
 *
 * The data each action returns mirrors the matching chat tool's own output
 * (`packages/ai/src/chat/tools.ts`) exactly, because the same card component
 * renders both (`cardIdForPart`, @repo/ui) — that shape is a UI contract, so
 * changing one means changing the other.
 */

/** The actions a tap is allowed to run, and how each one answers. Anything
 * not on this list is a 400 — `toolType` arrives off the wire and ends up as
 * a persisted part type, so it can never be free text. */
const ACTIONS: Record<string, (userId: string) => Promise<unknown>> = {
  // The mood scale fetches nothing — the card exists so a rating is one tap
  // instead of a typed number, and the rating itself arrives later as a real
  // user turn. Echoes the same shape `request_mood_rating` returns.
  "tool-request_mood_rating": async () => ({
    question: null,
    min: MIN_MOOD_RATING,
    max: MAX_MOOD_RATING,
  }),

  "tool-goals_list": async (userId) => {
    const goals = await listGoals(userId);
    return {
      goals: goals.map((g) => ({
        ...g,
        firstMentioned: g.firstMentioned.toISOString(),
        lastMentioned: g.lastMentioned.toISOString(),
        createdAt: g.createdAt.toISOString(),
      })),
    };
  },

  // Cache-only, same as the `insights_get` tool: a quick action never spends
  // the compute call. An absent cache entry is a first-class empty state.
  "tool-insights_get": async (userId) => {
    const result = await getCachedInsightWithMeta(userId, "overview");
    if (!result) return { kind: "overview", empty: true };
    return {
      kind: "overview",
      empty: false,
      payload: result.payload,
      computedAt: result.computedAt.toISOString(),
      stale: result.stale,
    };
  },

  // A plain array, not wrapped in an object — `sessions_history`'s listing
  // shape, which `SessionsListCard` reads.
  "tool-sessions_history": async (userId) => {
    const sessions = await listUnifiedSessions(userId, MAX_UNIFIED_SESSIONS);
    return sessions.map((s) => ({
      id: s.id,
      title: s.title,
      createdAt: s.date.toISOString(),
      status: s.status,
      technique: s.technique,
      url: `/sessions/${s.slug ?? s.id}`,
    }));
  },
};

/** Cap on the client-generated row id (`direct-{toolType}-{timestamp}`). Long
 * enough for that shape and a cuid, short enough that nothing enormous
 * reaches a primary key. */
const MAX_ACTION_ID_LENGTH = 120;

export async function POST(req: Request) {
  const access = await checkAppAccess();
  if (access.status !== "ok") {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { id?: unknown; toolType?: unknown; newTopic?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const toolType = typeof body.toolType === "string" ? body.toolType : "";
  const run = Object.hasOwn(ACTIONS, toolType) ? ACTIONS[toolType] : undefined;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!run || !id || id.length > MAX_ACTION_ID_LENGTH) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const userId = access.session.user.id;

  let output: unknown;
  try {
    output = await run(userId);
  } catch (err) {
    console.error(`[chat] quick action ${toolType} failed`, err);
    return NextResponse.json({ error: "action_failed" }, { status: 500 });
  }

  // Persisting is not allowed to cost the user their card: they tapped for
  // the data, and the data is in hand. A failed write means this action is
  // missing from the transcript after a reload — worth logging, not worth
  // failing the tap over.
  let persistedId = id;
  try {
    const row = await appendMainThreadAction(userId, {
      id,
      toolType,
      output,
      topicShift: body.newTopic === true,
    });
    persistedId = row.id;
  } catch (err) {
    console.error("[chat] failed to record quick action in the main thread", err);
  }

  return NextResponse.json({ id: persistedId, output });
}
