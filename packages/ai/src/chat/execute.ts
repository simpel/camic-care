import "server-only";
import {
  convertToModelMessages,
  safeValidateUIMessages,
  stepCountIs,
  type StopCondition,
  type ToolSet,
  type UIMessage,
} from "ai";
import { logFailOpenLlmError, runStreamText, type Defer } from "../run-llm";
import type { Feature } from "../models";
import {
  CHAT_SYSTEM_PROMPT,
  buildChatTools,
  buildClientContextPrompt,
  buildIntakeSystemPrompt,
  buildSessionSystemPrompt,
  buildSessionContextPrompt,
  buildGenericSessionSystemPrompt,
  buildTopicShiftMarkerPrompt,
  buildSuggestionSignalDirective,
  buildCompactedHistoryPrompt,
} from "./index";
import { refreshFormulationIfStale } from "../intake";
import {
  CRISIS_SYSTEM_DIRECTIVE,
  createCrisisComplianceTransform,
  detectCrisisSignalAcrossRecentTurns,
  verifyCrisisReply,
} from "../safety";
import { textFromMessageParts } from "../summaries";
import { generateSessionTitle } from "./session-title";
import { estimateTokens, trimMessagesToBudget } from "./history-budget";
import { classifyTopicShift } from "./topic-shift";
import {
  computeWindowSignalScore,
  clearsSuggestionGate,
  classifySuggestionRelevance,
  probeTurnProximity,
  type WindowSignalScore,
} from "./suggestion-signal";
import { getSuggestionPolicyCached } from "../suggestion-policy-cache";
import { getEntitlements, UsageLimitError } from "@repo/billing";
import {
  Prisma,
  buildSessionSlug,
  prisma,
  truncateThreadTitle,
  type SuggestionPolicy,
} from "@repo/db";
import {
  appendUserTurn,
  getCurrentTopicBoundary,
  getIntakeState,
  getThreadCompaction,
  offersInTopicWindow,
  recentlyDeclinedTechniqueIds,
  refineSessionThreadTitle,
  resolveProfileId,
  windowTurnProximities,
} from "@repo/db/queries";

/** Window size (in user turns, current turn included) for the rolling crisis
 * check: distress disclosed gradually across several turns can escalate to
 * an obvious signal even when no single message trips the keyword backstop
 * on its own (issue #183). Concatenating a short trailing window before the
 * pattern pass catches most of that gap without a new classifier. */
const CRISIS_ROLLING_WINDOW_USER_TURNS = 5;

/** Hard ceiling on how many stored messages are read for a turn at all.
 *
 * This read was unbounded until now: every `ChatMessage` row the thread had,
 * with its full `parts` JSON, on every turn — then re-sent to the provider
 * once per tool-loop step. A thread that got used got monotonically slower
 * and dearer, and nothing capped it. This bounds the *read*;
 * `MAX_HISTORY_INPUT_TOKENS` below bounds what actually goes to the model,
 * which is the tighter of the two in practice. Older context is carried by
 * the thread's compaction summary rather than replayed. */
const MODEL_HISTORY_MESSAGES = 60;

/** Token budget for the messages array of a chat prompt — the thread plus
 * this turn, but not the system prompt or the tool schemas.
 * `trimMessagesToBudget` drops whole turns off the front to fit.
 *
 * Sized to leave a long thread recognizably itself while keeping the
 * per-turn cost flat instead of proportional to the thread's age. The
 * estimate this is measured against is deliberately pessimistic — see
 * `history-budget.ts`. */
const MAX_HISTORY_INPUT_TOKENS = 24_000;

/** Hard ceiling on the tool loop — `stopWhen`'s step count. */
const CHAT_MAX_STEPS = 8;

/** What the credit reservation prices for, which is deliberately *not*
 * `CHAT_MAX_STEPS`. Most turns are a single step; a turn that reaches for a
 * tool is two or three. Reserving for eight would refuse turns a user could
 * comfortably afford, and the hold is refunded at settle either way — so the
 * estimate aims at the common case's order of magnitude rather than the
 * worst case's. See `estimateMilliCreditsForResolution`. */
const CHAT_EXPECTED_STEPS = 2;

/** Wall-clock budget for the whole tool loop, paired with `CHAT_MAX_STEPS`.
 *
 * A step count alone says nothing about elapsed time, and the route's
 * `maxDuration` is 120s — so a slow eight-step turn could be killed
 * mid-stream by the platform, which loses the assistant reply entirely
 * (`onFinish` never fires, so nothing is persisted and the hold is left to
 * the sweeper). Stopping the loop ourselves, with headroom to spare, ends the
 * turn on a real reply instead: shorter than it might have been, but streamed,
 * persisted, and settled. */
const CHAT_STEP_DEADLINE_MS = 90_000;

/**
 * A `stopWhen` condition that ends the tool loop once `budgetMs` has elapsed.
 *
 * The AI SDK evaluates stop conditions between steps, so this can't interrupt
 * a step already in flight — it stops the loop from starting another one,
 * which is exactly what's wanted: the step in progress finishes and streams,
 * rather than being cut off.
 */
function withinDeadline(budgetMs: number): StopCondition<ToolSet> {
  const deadline = Date.now() + budgetMs;
  return () => Date.now() >= deadline;
}

/** Once a session thread has this many stored messages, its placeholder
 * "{technique} session" title is regenerated from the transcript so far
 * (see generateSessionTitle) — enough turns to actually name the session,
 * not so many that it's still the placeholder deep into the conversation. */
const SESSION_RETITLE_AFTER_MESSAGES = 4;

/** Age from a stored birth year, to the nearest year. Coarse on purpose:
 * the preface says "34", never a birthday, and a year is all that ever
 * reaches a model. */
function ageFromBirthYear(birthYear: number | null): number | null {
  if (birthYear === null) return null;
  return new Date().getFullYear() - birthYear;
}

/** Whole days since the topic a session's context brief was built from, for
 * `buildSessionContextPrompt`'s framing. Floored, so "yesterday evening" is
 * 0 or 1 rather than 0.6 — the prompt renders this as prose ("2 days ago"),
 * and a session opened hours after the conversation should read as today.
 * Null in, null out: see that function's `ageDays`. */
function topicAgeInDays(topicAt: Date | null): number | null {
  if (!topicAt) return null;
  const elapsed = Date.now() - topicAt.getTime();
  return Math.max(0, Math.floor(elapsed / 86_400_000));
}

/** The `UIMessage` counterpart to `textFromMessageParts` — this turn's own
 * incoming message, which carries typed `parts` rather than a stored JSON
 * blob. Deliberately *not* also called `textFromParts`: that name used to
 * mean this here and the opposite in `../summaries`, and a caller duly passed
 * the wrong one. */
function textFromUiMessage(message: UIMessage): string {
  return message.parts
    .filter((part): part is Extract<typeof part, { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join("");
}

/**
 * Structural compliance signal for a suggestion-flagged turn (the
 * belt-and-suspenders half of `SuggestionSignalEvent` — see its doc
 * comment in schema.prisma): did the persisted assistant reply actually do
 * what the directive asked, i.e. search the catalogue? This checks
 * structure, not prose quality — the same "verify what actually happened"
 * posture as the crisis-compliance check above.
 *
 * `complied` used to also count a `sessions_start` call, since the directive
 * described a two-step chain ending in the model opening a generic session
 * itself. It can't any more: a session only opens when the user taps the
 * card the search draws (`POST /api/chat/sessions`), so a search *is* the
 * whole of what a turn can be asked to do, and whether an offer was accepted
 * is a separate question from whether one was made.
 *
 * `searchedButNoMatch` is kept, but it no longer marks a failure — a search
 * that matched nothing still renders a general-session option, so the turn
 * did offer something. It stays recorded because it's the honest measure of
 * catalogue coverage: a run of these is the catalogue missing a topic people
 * keep bringing, which is worth knowing even now that it isn't a dead end.
 */
function suggestionComplianceFromParts(assistantParts: Record<string, unknown>[]): {
  complied: boolean;
  searchedButNoMatch: boolean;
} {
  const searchPart = assistantParts.find((part) => part.type === "tool-techniques_search");
  if (!searchPart) return { complied: false, searchedButNoMatch: false };

  // `{ results }` today; a bare array in rows written before the search
  // carried its own offer (`tools.ts`), which this still has to read
  // correctly — it's summed across turns, so a shape it can't parse would
  // quietly read as "matched something".
  const output = (searchPart as { output?: unknown }).output;
  const results = Array.isArray(output)
    ? output
    : (output as { results?: unknown } | undefined)?.results;
  return { complied: true, searchedButNoMatch: Array.isArray(results) && results.length === 0 };
}

/**
 * Builds a UIMessage-shaped parts array for the assistant's turn from
 * streamText's aggregated `content` (GenerateTextEndEvent['content']),
 * which interleaves text and tool-call/tool-result/tool-error entries
 * across every step of the tool loop.
 */
function buildAssistantParts(
  content: readonly { type: string; [key: string]: unknown }[],
): Record<string, unknown>[] {
  const parts: Record<string, unknown>[] = [];
  const indexByCallId = new Map<string, number>();

  for (const item of content) {
    if (item.type === "text" && typeof item.text === "string") {
      parts.push({ type: "text", text: item.text });
      continue;
    }

    if (item.type === "tool-call") {
      const toolCallId = item.toolCallId as string;
      const index =
        parts.push({
          type: `tool-${item.toolName as string}`,
          toolCallId,
          state: "input-available",
          input: item.input,
        }) - 1;
      indexByCallId.set(toolCallId, index);
      continue;
    }

    if (item.type === "tool-result" || item.type === "tool-error") {
      const toolCallId = item.toolCallId as string;
      const updated =
        item.type === "tool-result"
          ? {
              type: `tool-${item.toolName as string}`,
              toolCallId,
              state: "output-available",
              input: item.input,
              output: item.output,
            }
          : {
              type: `tool-${item.toolName as string}`,
              toolCallId,
              state: "output-error",
              input: item.input,
              // A fixed marker, never `String(item.error)`. A persisted part
              // is durable, is re-served to the browser on every history
              // load, and is read back into the next turn's context — so a
              // raw provider/Prisma message here would outlive the failure it
              // described and reach both a screen and a prompt. The failed
              // state plus the tool's name is what the UI renders
              // (`ToolActivity`'s FAILED_CALL_MESSAGE); the real error is in
              // the server logs, where it belongs.
              errorText: "tool_failed",
            };
      const index = indexByCallId.get(toolCallId);
      if (index !== undefined) {
        parts[index] = updated;
      } else {
        parts.push(updated);
      }
    }
  }

  return parts;
}

/**
 * Mutates `assistantParts` in place so a persisted crisis-flagged turn
 * always carries the expected hotline resources, independent of whether
 * `createCrisisComplianceTransform` already added them to the live stream
 * (see the comment on `experimentalTransform` at this file's
 * `runStreamText` call site) — this is the persistence-side half of the
 * same check, kept deliberately independent rather than trusting that the
 * transform ran.
 *
 * Concatenates every `{ type: "text" }` part's text into one string (the
 * shape `buildAssistantParts` produces), runs it through
 * `verifyCrisisReply`, and — only if resources are missing — appends the
 * deterministic fallback onto the last text part, or adds a new one if the
 * turn had no text at all (e.g. it ended on a tool call). A no-op when the
 * reply is already compliant.
 *
 * Returns whether it had to append — i.e. whether the model ignored
 * CRISIS_SYSTEM_DIRECTIVE. That's recorded on the turn's `CrisisSignalEvent`:
 * the append has always happened silently, so nobody ever learned the
 * directive wasn't being followed, and the backstop firing often is exactly
 * the signal worth acting on.
 */
function patchAssistantPartsForCrisisCompliance(assistantParts: Record<string, unknown>[]): boolean {
  const isTextPart = (part: Record<string, unknown>): part is { type: "text"; text: string } =>
    part.type === "text" && typeof part.text === "string";

  const combinedText = assistantParts
    .filter(isTextPart)
    .map((part) => part.text)
    .join("");

  const { compliant, text } = verifyCrisisReply(combinedText);
  if (compliant) return false;

  const appended = text.slice(combinedText.length);
  const lastTextIndex = assistantParts.map(isTextPart).lastIndexOf(true);

  if (lastTextIndex === -1) {
    assistantParts.push({ type: "text", text: appended });
    return true;
  }

  const lastTextPart = assistantParts[lastTextIndex] as { type: "text"; text: string };
  lastTextPart.text = `${lastTextPart.text}${appended}`;
  return true;
}

export type ExecuteChatTurnArgs = {
  userId: string;
  threadId?: string;
  message: UIMessage;
  defer: Defer;
  /** Correlation id for everything this turn spends and logs — the reply, the
   * classifiers running beside it, and the signal events. Optional so the
   * eval harness can leave it off; a turn without one is simply untraceable,
   * not broken. See `LlmUsage.turnId`. */
  turnId?: string;
  /** Which `Feature` resolves the model for the *main conversational* call
   * only — the topic-shift/suggestion-signal classifiers and crisis
   * detection are unaffected, since what's being compared across models is
   * chat's own reply/tool-calling behavior, not the cheap supporting
   * classifiers. Defaults to `"chat"`, the real product feature every live
   * call site uses; the chat-guardrails eval harness (`evals/src/run.ts`)
   * passes `"chat_eval"` instead, so an admin can point the harness at a
   * candidate model via `/admin/models` without ever touching the preset
   * assignment real users are served from. See `chat_eval`'s doc comment
   * in `../models.ts`. */
  feature?: Feature;
};

/**
 * A box the topic-shift classifier writes into once it settles, since it now
 * runs alongside the stream rather than ahead of it.
 *
 * Mutable and read late on purpose. The verdict's only consumer is the
 * "start a new topic?" card, which the client can't show until the turn has
 * finished streaming — so the route reads `proposed` at the stream's finish
 * event, by which point a 32-output-token classifier has long since answered.
 * Still `false` if it hasn't (or if it failed, or timed out): the same
 * fail-open the awaited version had, now costing nothing on the way in.
 */
export type TopicShiftVerdict = { proposed: boolean };

export type ExecuteChatTurnResult =
  | { type: "not_found" }
  | {
      type: "usage_limit";
      periodEnd: string | null;
      currentPlanCredits: number | null;
    }
  /** This exact message is already on the thread — the client's id collided
   * with a row `appendUserTurn` had already written. Nothing further runs: no
   * model call, no second copy of the turn. The caller answers 409, and the
   * client is expected to already be showing the turn it duplicated. */
  | { type: "duplicate"; threadId: string; threadSlug: string | null }
  | {
      type: "success";
      threadId: string;
      threadSlug: string | null;
      /** Whether this turn's own message was just flagged as opening a new
       * topic — now only ever true for a deliberate hard signal (a brand-new
       * thread, or a fresh start from `/`). Relayed to the client on the
       * finished message's metadata so it can patch the just-sent message
       * without a reload. */
      topicShift: boolean;
      /** Where the classifier's verdict lands. Read at the stream's finish
       * event rather than up front, because the classifier runs concurrently
       * with the stream now — see `TopicShiftVerdict`. Never true at the same
       * time as `topicShift`: a boundary that already exists needs no
       * proposal, and a hard signal skips the classifier entirely. */
      topicShiftVerdict: TopicShiftVerdict;
      result: Awaited<ReturnType<typeof runStreamText>>;
    };

export async function executeChatTurn({
  userId,
  threadId,
  message,
  defer,
  turnId,
  feature = "chat",
}: ExecuteChatTurnArgs): Promise<ExecuteChatTurnResult> {
  // Independent reads, so they go together rather than one after the other —
  // this pair used to be two serial round-trips at the very top of every turn.
  const [profileId, thread] = await Promise.all([
    resolveProfileId(userId),
    threadId
      ? prisma.chatThread.findUnique({
        where: { id: threadId },
        include: {
          // Newest page only, reversed back to chronological below. This read
          // used to be unbounded — every row the thread had ever accumulated,
          // `parts` JSON included — which made a long-lived main thread slower
          // and dearer on every single turn. `MODEL_HISTORY_MESSAGES` is the
          // outer bound on how much of a thread can reach a model at all; the
          // token budget below trims further within it, and anything older is
          // represented by the thread's compaction summary instead.
          messages: { orderBy: { createdAt: "desc" }, take: MODEL_HISTORY_MESSAGES },
          technique: {
            select: {
              name: true,
              description: true,
              prompt: true,
              completionCriteria: true,
              variables: {
                select: { name: true, label: true, description: true, required: true },
                orderBy: { order: "asc" },
              },
            },
          },
          },
        })
      : null,
  ]);

  if (threadId && !thread) {
    return { type: "not_found" };
  }
  if (thread && thread.profileId !== profileId) {
    return { type: "not_found" };
  }

  // The include above reads newest-first so `take` keeps the *recent* page;
  // everything downstream wants chronological order, so flip it back once here
  // rather than at each use.
  const storedMessages = thread ? [...thread.messages].reverse() : [];

  const previousMessages: UIMessage[] = storedMessages.map((m) => ({
    id: m.id,
    role: m.role as UIMessage["role"],
    parts: m.parts as UIMessage["parts"],
  }));

  // Topic-shift detection AND the windowed technique/session-suggestion
  // signal (both main-thread only — a session thread is already scoped to
  // one technique, so neither concept applies there) share one notion of
  // "the current topic window": everything since the latest message
  // flagged topicShift (getCurrentTopicBoundary), or the whole thread when
  // nothing's been flagged yet.
  //
  // A topic boundary is only ever something the user did deliberately, and
  // the two hard signals are exactly that — they never touch the model: a
  // brand-new main thread (`!thread`, the profile's very first-ever message)
  // or a message that arrived via the homepage composer's fresh-visit flow
  // (`isNewTopicEntry`, set client-side — see chat-client.tsx's
  // autoSendPendingMessage effect), i.e. someone starting fresh from `/`.
  // Both are boundaries on the spot.
  //
  // Everything else is a *proposal*: the classifier runs on every user turn
  // and, when it thinks the subject moved on, the client asks before anything
  // is written (`topicShiftProposed`). Nothing about a topic is inferred from
  // elapsed time any more — the old 8h-gap gate both hid the detection behind
  // a long absence and then applied its verdict unasked.
  //
  // The suggestion signal is a separate cascade over the same window
  // (`@repo/ai/chat/suggestion-signal` — consensus across the window, not a
  // single message, per the app's own design decision): a cue-proximity probe
  // gates an arithmetic check over the window's user turns, which in turn gates
  // the one classifier call. A proactive offer already made somewhere in this
  // window suppresses it outright (hysteresis — one offer per topic, not one
  // per turn), counted off `TechniqueOffer` by `offersInTopicWindow`.
  //
  // Both fail closed — a classifier error never blocks the turn, it just
  // means this turn isn't flagged.
  const isMainThread = !thread || thread.kind === "main";
  let thisTurnIsTopicShift = false;
  let thisTurnShouldSuggest = false;
  /** True when the user created this boundary themselves, so no classifier is
   * asked whether the subject moved — they already said so. */
  let hardSignal = false;
  /** The current topic window, redacted-transcript shaped, shared by both
   * classifiers below. Computed here with the rest of the free pre-flight
   * arithmetic; consumed after the entitlement check. */
  let windowAsTranscript: { role: string; parts: unknown }[] = [];
  /** Whether the suggestion cascade's two deterministic layers cleared, i.e.
   * whether the one paid relevance call is warranted at all. */
  let suggestionGateCleared = false;
  /** `createdAt` of the current topic window's boundary message, hoisted to
   * function scope so both `buildChatTools` (which stamps it onto a
   * `TechniqueOffer`) and `onFinish` can reach it. Null is common and
   * legitimate — a thread still on its first topic has no boundary, since one
   * only exists once a shift has been user-confirmed. */
  let topicBoundaryAt: Date | null = null;
  /** The deterministic gate's own inputs, kept so `SuggestionGateEvent` can
   * record *why* the gate decided what it did. Without this the table can only
   * say the gate fired, which is exactly what made the old
   * `SuggestionSignalEvent` unable to answer whether a threshold change
   * helped. */
  let gateSnapshot: WindowSignalScore | null = null;
  /** Layer 1 in flight. Started in the pre-flight block and awaited just before
   * the classifier, so the embedding overlaps the entitlement check and the
   * user-turn write instead of adding a round-trip ahead of them. */
  let suggestionProbePromise: Promise<WindowSignalScore> | null = null;
  /** How many **proactive** offers this topic window has already had, in
   * flight. One read serving both jobs it is needed for: the hysteresis check
   * ("has this topic already been offered something?") and the
   * `maxOffersPerWindow` ceiling, which used to be a message scan and a count
   * respectively — two mechanisms inferring one fact, neither of which looked
   * at `proactive`. */
  let offersInWindowPromise: Promise<number> | null = null;
  let suggestionPolicy: SuggestionPolicy | null = null;
  let suggestionSuppressedReason: string | null = null;
  /** Techniques the re-offer cooldown keeps out of this turn's search. Only
   * ever populated for a proactive turn — see where it is filled in below. */
  let excludeTechniqueIds: string[] = [];

  if (isMainThread && message.role === "user") {
    hardSignal =
      !thread ||
      (message.metadata as { isNewTopicEntry?: boolean } | undefined)?.isNewTopicEntry === true;

    if (hardSignal) {
      thisTurnIsTopicShift = true;
    }

    // Window computation (and the suggestion-signal cascade below) runs
    // even on a brand-new thread's very first message — `windowMessages`
    // is simply empty in that case, so the window is just this one
    // message. That matters: a single opening message loaded enough to
    // clear the diversity bar on its own (see clearsSuggestionGate) should
    // still be able to fire, the same way it would on turn 3 of an
    // existing thread. Only the topic-shift *classifier* below stays
    // scoped to an existing thread — its own soft-signal gates (an 8h gap,
    // a session return) are meaningless without one, and its hard signal
    // above already covers a new thread directly.
    let windowMessages: { role: string; parts: unknown; createdAt: Date }[] = storedMessages;
    if (thread) {
      try {
        const boundary = await getCurrentTopicBoundary(thread.id);
        if (boundary) {
          topicBoundaryAt = boundary.createdAt;
          windowMessages = storedMessages.filter(
            (m) => m.createdAt.getTime() >= boundary.createdAt.getTime(),
          );
        }
      } catch (err) {
        console.error("[chat] failed to load current topic boundary", err);
      }
    }
    windowAsTranscript = windowMessages.map((m) => ({ role: m.role, parts: m.parts }));

    // The policy read is a cached in-process lookup
    // (suggestion-policy-cache.ts) rather than a query on most turns. Failing
    // to resolve it fails the gate closed for this turn: guessing a threshold
    // would either offer techniques on no evidence or silently disable the
    // feature, and both are worse than one skipped offer.
    try {
      suggestionPolicy = await getSuggestionPolicyCached();
    } catch (err) {
      console.error("[chat] suggestion policy unavailable — skipping the gate this turn", err);
    }

    if (suggestionPolicy) {
      // An unmeasured baseline, overwritten by the probe below when one runs.
      // Without it, a turn suppressed before layer 1 would write no gate event
      // at all, and "the gate cleared and we deliberately held back" would stop
      // being distinguishable from "it never cleared" — which is the one
      // comparison /admin/suggestions exists to make.
      gateSnapshot = computeWindowSignalScore({
        priorProximities: [],
        turnProximity: null,
        minProximity: suggestionPolicy.minProximity,
      });
    }

    if (suggestionPolicy) {
      // Hysteresis, one proactive offer per topic window — read here and
      // consumed below alongside the probe, rather than checked twice by two
      // different mechanisms. It used to be a free scan of the window's stored
      // assistant parts for a resolved `tool-techniques_search`, with the
      // `maxOffersPerWindow` count as a second, separate check further down;
      // neither filtered on `proactive`, so someone who *asked* for a technique
      // spent the window's budget on their own request. `TechniqueOffer`
      // records that distinction outright, so one count now answers both.
      //
      // Started here rather than awaited: it overlaps the entitlement check
      // exactly as the probe does, so replacing a free in-memory scan with an
      // indexed count costs no wall clock. It does mean the probe's embedding
      // is now spent on turns hysteresis will suppress — about a millionth of a
      // dollar, and it buys something: a suppressed turn's proximity is
      // recorded rather than logged as unmeasured, so the window's proximity
      // series stays complete for the arithmetic and for /admin/suggestions.
      if (thread) {
        offersInWindowPromise = offersInTopicWindow(userId, thread.id, topicBoundaryAt).catch(
          (err: unknown) => {
            // Fail open, unchanged from where this check used to live: a
            // countable ceiling failing to be counted shouldn't cost someone a
            // genuinely useful offer.
            console.error("[chat] failed to count offers in the topic window", err);
            return 0;
          },
        );
      }
      // Layer 1 of the cascade: how near this turn comes to anything in the cue
      // catalogue. Started here and awaited below the entitlement check, the
      // same way `intakePromise` is — it is one embedding plus one indexed
      // read, and there is nothing between the two points that depends on it,
      // so it costs no wall-clock rather than adding a round-trip.
      //
      // This used to be free, pure arithmetic over a list of affect words, and
      // that is exactly what made it blind: a window could be ten turns of
      // frustration and rumination and score zero. One embedding per turn is
      // about a millionth of a dollar, charged to no one's credits, and it
      // cannot be blind to a phrasing nobody enumerated.
      const policy = suggestionPolicy;
      const priorProximitiesPromise = thread
        ? windowTurnProximities(thread.id, topicBoundaryAt).catch((err: unknown) => {
            // Fail toward this turn alone rather than dropping the gate: the
            // current turn's own proximity is the load-bearing half, and losing
            // the window's history only costs the accumulation branch.
            console.error("[chat] failed to read window proximities", err);
            return [] as number[];
          })
        : Promise.resolve([] as number[]);

      suggestionProbePromise = (async () => {
        const [probe, priorProximities] = await Promise.all([
          probeTurnProximity({
            text: textFromUiMessage(message),
            policy,
            // The gate is by definition unsolicited, so the probe is held to
            // the same tier floor the proactive search will be — it must not
            // clear on a cue the search would then filter out.
            proactive: true,
          }),
          priorProximitiesPromise,
        ]);
        return computeWindowSignalScore({
          priorProximities,
          turnProximity: probe.proximity,
          // Layer 1's own wall clock, carried to `SuggestionGateEvent`. The
          // probe times itself: out here it runs alongside the proximity read
          // above, so a stopwatch around this `Promise.all` would measure the
          // slower of the two rather than the cue scan.
          probeMs: probe.probeMs,
          minProximity: policy.minProximity,
        });
      })();
    }
  }

  // Started here, awaited much further down: the intake state is needed to
  // build the tools and the system prompt, but nothing between here and there
  // depends on it, so it overlaps the entitlement check, the user-turn write,
  // and the suggestion classifier instead of adding a round-trip after them.
  // The `catch` keeps an early `return` below (402, duplicate) from leaving
  // this as an unhandled rejection; the awaiting site re-throws it.
  const intakePromise = getIntakeState(userId).catch((err: unknown) => {
    return { error: err } as const;
  });

  const entitlements = await getEntitlements(userId);
  if (!entitlements.canUseLlm) {
    const periodEnd = entitlements.periodEnd?.toISOString() ?? null;
    const lastStored = previousMessages.at(-1);
    const alreadyBlocked =
      lastStored?.role === "assistant" &&
      lastStored.parts.some((part) => part.type === "tool-upgrade_required");

    const currentSubscription = await prisma.subscription.findUnique({
      where: { profileId },
      select: { tier: { select: { credits: true } } },
    });
    const currentPlanCredits = currentSubscription?.tier.credits ?? null;

    if (thread && !alreadyBlocked) {
      const returnPath =
        thread.kind === "session" ? `/sessions/${thread.slug ?? thread.id}` : "/";
      await prisma.$transaction([
        prisma.chatMessage.create({
          data: {
            threadId: thread.id,
            role: "assistant",
            parts: [
              {
                type: "tool-upgrade_required",
                toolCallId: `usage-limit-${thread.id}-${Date.now()}`,
                state: "output-available",
                input: {},
                output: { periodEnd, returnPath, currentPlanCredits },
              },
            ] as unknown as Prisma.InputJsonValue,
          },
        }),
        prisma.chatThread.update({ where: { id: thread.id }, data: { updatedAt: new Date() } }),
      ]);
    }

    return { type: "usage_limit", periodEnd, currentPlanCredits };
  }

  let activeThread =
    thread ??
    (await prisma.chatThread.create({ data: { profileId, title: null, kind: "main" } }));

  if (!thread && message.role === "user") {
    const title = truncateThreadTitle(textFromUiMessage(message)) || null;
    const [updatedThread] = await prisma.$transaction([
      title
        ? prisma.chatThread.update({
            where: { id: activeThread.id },
            data: { title, slug: buildSessionSlug(title, activeThread.id) },
          })
        : prisma.chatThread.findUniqueOrThrow({ where: { id: activeThread.id } }),
      prisma.profile.updateMany({
        where: { id: profileId, mainThreadId: null },
        data: { mainThreadId: activeThread.id },
      }),
    ]);
    activeThread = updatedThread;
  }

  // The user's own message goes in *now*, before anything that can fail
  // expensively. It used to be written in `onFinish` alongside the assistant
  // reply, which meant a stream that died — a provider error, or the route's
  // maxDuration cut — took the user's message down with the reply that never
  // came: they'd watch text appear, reload, and find nothing. Writing it up
  // front also makes the turn idempotent, since the row is keyed on the id
  // the browser generated (see `appendUserTurn`): the retry after a lost
  // response, the double-tap, and the second tab all collide here instead of
  // running a second model call and appending a second copy.
  if (message.role === "user") {
    const appended = await appendUserTurn(userId, {
      threadId: activeThread.id,
      id: message.id,
      parts: message.parts as unknown as Prisma.InputJsonValue,
      topicShift: thisTurnIsTopicShift,
    });
    if (appended && !appended.created) {
      return {
        type: "duplicate",
        threadId: activeThread.id,
        threadSlug: activeThread.slug,
      };
    }
    // `null` means the id was unusable or the thread wasn't the caller's —
    // the latter can't happen (ownership was checked above, and a thread we
    // just created is ours), so this is a malformed client id. Fall through
    // rather than fail the turn: the reply is worth more to the user than
    // the row, and `onFinish` still records the assistant side.
    if (!appended) {
      console.error("[chat] user turn not persisted — unusable client message id");
    }
  }

  // The two classifiers, deliberately downstream of both the entitlement
  // check and the write above. They're the only part of pre-flight that
  // costs credits, so a user who can't be served this turn no longer pays
  // for them, and a duplicate submit has already returned by here. Both
  // fail open — an error, or a timeout, means this turn simply isn't flagged.
  //
  // Only one of them blocks. The suggestion directive has to be in the
  // system prompt, so its verdict is needed before the stream opens. The
  // topic-shift verdict isn't: all it does is decide whether the client
  // raises a "start a new topic?" card, and that card only renders once the
  // turn has finished streaming anyway (`!isBusy`, chat-client.tsx). So it
  // runs *alongside* the stream and is read at the finish event — a whole
  // model round-trip that used to sit between the user pressing send and the
  // first token, buying nothing.
  //
  // Every main-thread user turn is still classified, not just one following a
  // long pause: a topic turns over when the *writing* moves on, and the clock
  // has nothing to say about that. What a true verdict buys is a question,
  // not a boundary — the user is the one who decides a topic has changed
  // (POST /api/chat/topic-shift); this only notices and asks.
  const topicShiftVerdict: TopicShiftVerdict = { proposed: false };
  if (isMainThread && message.role === "user") {
    if (thread && !hardSignal) {
      // Not awaited. The promise is left to settle on its own and the result
      // dropped into `topicShiftVerdict`, which the route reads when the
      // stream finishes. `catch` is attached here rather than left to the
      // caller precisely because nothing awaits this — an unhandled rejection
      // would take the process down over a classifier.
      void classifyTopicShift({
        userId,
        profileId,
        turnId,
        windowMessages: windowAsTranscript,
        newMessage: { role: message.role, parts: message.parts },
        defer,
      })
        .then((proposed) => {
          topicShiftVerdict.proposed = proposed;
        })
        .catch((err: unknown) => {
          logFailOpenLlmError("[chat] topic-shift classification failed", err);
        });
    }

    // Layer 1 lands here — far enough down that the embedding it needed has
    // been in flight across the entitlement check and the user-turn write.
    if (suggestionProbePromise && suggestionPolicy) {
      gateSnapshot = await suggestionProbePromise;
      suggestionGateCleared = clearsSuggestionGate(gateSnapshot, suggestionPolicy);
      if (!suggestionGateCleared) suggestionSuppressedReason = "below_proximity_bar";
    }

    // The per-window ceiling — hysteresis and `maxOffersPerWindow` are the same
    // question asked once, off the count started in the pre-flight block above.
    // Checked before the paid classifier rather than after: exceeding it means
    // no offer is going to be made, so spending a model call to decide whether
    // one *would have been* warranted is pure waste.
    //
    // Its ordering against the proximity bar flipped with the move, and the new
    // one is the more useful of the two: hysteresis used to run first and mask
    // everything behind it, so every turn in a spent window logged
    // `already_offered_in_window` whether or not it had any signal at all. Now
    // a turn that would not have cleared the bar anyway says so, which is what
    // separates "the window was spent" from "nothing here would have fired".
    //
    // **An offer row whose card never rendered still counts here**, and that is
    // a deliberate change. The scan this replaced required the stored tool part
    // to be `output-available`, so a turn that failed after `techniques_search`
    // ran left nothing suppressing the next turn. `recordTechniqueOffer` writes
    // from inside the tool's `execute`, so that row exists regardless — and
    // distinguishing "rendered" from "written" would mean the client
    // acknowledging each card, i.e. reintroducing the second source of truth
    // this change exists to delete (a second source that was itself wrong, in
    // that it counted requested searches against a proactive budget). The cost
    // of counting it is bounded and small: the person loses *unprompted* offers
    // for the rest of this topic, never the ability to ask — an explicit ask is
    // answered by the model and gated by none of this — and the next topic
    // boundary reopens the window. The cost of not counting it would be
    // unbounded: no mechanism at all against re-offering.
    if (suggestionGateCleared && suggestionPolicy && offersInWindowPromise) {
      const alreadyOffered = await offersInWindowPromise;
      if (alreadyOffered >= suggestionPolicy.maxOffersPerWindow) {
        suggestionGateCleared = false;
        suggestionSuppressedReason = "already_offered_in_window";
      }
    }

    if (suggestionGateCleared && suggestionPolicy) {
      // The re-offer cooldown, started alongside the classifier rather than
      // after it: both are only reachable once the gate has cleared, neither
      // depends on the other, and the classifier's 4s ceiling is more than
      // enough room to hide one indexed read. `SuggestionPolicy
      // .reofferCooldownDays` was an admin knob wired to nothing until this
      // call — the function existed, was imported here, and was never invoked,
      // so cross-window repetition was prevented by nothing at all.
      //
      // Fails **open**, unlike the gate's other reads: a cooldown lookup that
      // throws searches without the exclusion. Re-offering something they
      // ignored last week is a much smaller harm than a failed analytics query
      // costing them the offer entirely.
      const cooldownPromise = recentlyDeclinedTechniqueIds(
        userId,
        suggestionPolicy.reofferCooldownDays,
      ).catch((err: unknown) => {
        console.error("[chat] failed to read the re-offer cooldown", err);
        return [] as string[];
      });

      try {
        thisTurnShouldSuggest = await classifySuggestionRelevance({
          userId,
          profileId,
          turnId,
          windowMessages: [...windowAsTranscript, { role: message.role, parts: message.parts }],
          defer,
        });
        if (!thisTurnShouldSuggest) suggestionSuppressedReason = "classifier_declined";
      } catch (err) {
        logFailOpenLlmError("[chat] suggestion-relevance classification failed", err);
        thisTurnShouldSuggest = false;
      }

      // Only awaited on a turn that is actually going to offer something. The
      // rejection is already handled above, so a declined turn simply drops the
      // promise rather than leaving it unhandled.
      if (thisTurnShouldSuggest) excludeTechniqueIds = await cooldownPromise;
    }
  }

  // Every session thread, technique-scoped or generic. The intake brief is
  // suppressed for all of them (below), which is why this keys on the
  // thread's *kind* rather than on whether a technique is attached: keying on
  // the technique meant a generic session — `technique: null` by definition —
  // read as "not a session", so an open intake dropped the interview
  // directive into a practice session, telling the model to run an intake in
  // the one place its own brief says to stay strictly on the exercise, and
  // without the tools to save a note anyway (`buildChatTools` builds those
  // for the main thread only).
  const isSessionThread = thread?.kind === "session";

  const intakeResult = await intakePromise;
  if ("error" in intakeResult) throw intakeResult.error;
  const intake = intakeResult;
  const intakeOpen = intake.status !== "complete";

  // A session thread gets no `techniques_search` at all (tools.ts's session
  // confinement), so the search policy only ever matters on the main thread.
  // Resolved here rather than inside the tool so every search in one turn is
  // judged against exactly one policy version, and so the tool's `execute`
  // stays free of its own configuration lookups.
  const searchPolicy = suggestionPolicy ?? (await getSuggestionPolicyCached());

  const tools = buildChatTools({
    userId,
    profileId,
    threadId: activeThread.id,
    threadSlug: activeThread.slug,
    threadKind: thread?.kind === "session" ? "session" : "main",
    // The session's opening turn: a session thread whose stored transcript is
    // still nothing but the assistant's opener, so the message being answered
    // is the app's own kickoff rather than anything the user typed
    // (`SESSION_KICKOFF_MESSAGE`, apps/web). `storedMessages` is the snapshot
    // read before `appendUserTurn` above wrote this turn's row, so it stays
    // false from the user's very first real reply onwards.
    sessionOpening: isSessionThread && !storedMessages.some((m) => m.role === "user"),
    intakeOpen,
    searchPolicy,
    // `proactive` is the turn's fact about itself, not the model's claim: an
    // offer the gate produced is restricted to techniques safe to surface
    // unprompted, and one the person asked for is not. Deriving it here rather
    // than accepting it as a tool argument is what makes that unforgeable.
    proactive: thisTurnShouldSuggest,
    // Empty on every turn the gate didn't produce, by construction — it is only
    // ever filled in inside the `thisTurnShouldSuggest` branch above. That is
    // the same derivation `proactive` gets and for the same reason: if someone
    // explicitly asks for the technique they ignored last week, they must still
    // find it, and that must not depend on a tool argument the model could set.
    excludeTechniqueIds,
    turnId,
    topicBoundaryAt,
    defer,
  });

  // Recent user turns (oldest first), current message last, capped to the
  // rolling window — this is a superset of the old single-message check
  // (the array degenerates to just [currentText] on a thread's first turn,
  // so that fast path's behavior is unchanged) while also catching distress
  // that only reads as a crisis signal once recent turns are read together.
  const recentUserTexts =
    message.role === "user"
      ? [
          ...previousMessages
            .filter((m) => m.role === "user")
            .slice(-(CRISIS_ROLLING_WINDOW_USER_TURNS - 1))
            .map(textFromUiMessage),
          textFromUiMessage(message),
        ]
      : [];

  const crisisSignal = detectCrisisSignalAcrossRecentTurns(recentUserTexts);

  // Filled in by `onFinish` below, read by the deferred write here. Safe in
  // that order without coordination: `onFinish` fires when the model stream
  // completes, which is before the HTTP response finishes, and `defer` is
  // Next's `after()` — it runs once the response is done. So the flag is
  // always settled by the time this reads it. Recorded as one write rather
  // than a create-then-update so the row is never briefly wrong.
  const crisisCompliance = { failed: false };

  if (crisisSignal) {
    defer(async () => {
      try {
        await prisma.crisisSignalEvent.create({
          data: { profileId, turnId, complianceFailed: crisisCompliance.failed },
        });
      } catch (err) {
        console.error("[chat] failed to log crisis signal event", err);
      }
    });
  }

  const validation = await safeValidateUIMessages<UIMessage>({
    messages: [...previousMessages, message],
    tools: tools as unknown as { [name: string]: import("ai").Tool<unknown, unknown> | undefined },
  });
  let validatedMessages: UIMessage[];
  if (validation.success) {
    validatedMessages = validation.data;
  } else {
    console.error("[chat] stored chat history failed validation, starting this turn fresh", validation.error);
    validatedMessages = [message];
  }

  // Second, tighter bound on top of the row cap on the read: 60 short turns
  // and 60 turns thick with tool results are wildly different prompts, and
  // only the token count knows the difference. Trimming after validation
  // rather than before means we only ever drop messages the model could
  // actually have been sent.
  const budgeted = trimMessagesToBudget(validatedMessages, MAX_HISTORY_INPUT_TOKENS);
  if (budgeted.droppedCount > 0) {
    console.log(
      `[chat] trimmed ${budgeted.droppedCount} message(s) from thread ${activeThread.id} to fit the input budget`,
    );
  }


  // Only worth a lookup when history was actually dropped: an untrimmed
  // thread has nothing missing for a recap to stand in for, and injecting
  // one anyway would tell the model there's an earlier conversation it
  // can't see when the whole thing is right there above.
  let compactedHistory: string | null = null;
  if (budgeted.droppedCount > 0) {
    try {
      const compaction = await getThreadCompaction(userId, activeThread.id);
      compactedHistory = compaction?.summary ?? null;
    } catch (err) {
      // Fail open, like every other optional brief: a turn without the
      // recap is a turn with a shorter memory, not a broken one.
      console.error("[chat] failed to load thread compaction", err);
    }
  }

  const system = [
    CHAT_SYSTEM_PROMPT,
    ...(intake.formulation
      ? [
          buildClientContextPrompt({
            name: intake.name,
            age: ageFromBirthYear(intake.birthYear),
            pronouns: intake.pronouns,
            occupation: intake.occupation,
            formulation: intake.formulation,
          }),
        ]
      : []),
    // Between "who this person is" and "what this session runs": why they're
    // here today. Session threads only — the main thread has its own history
    // in the prompt and its compaction recap below, so it needs none of this.
    ...(isSessionThread && thread?.contextBrief && thread.contextBriefOrigin
      ? [
          buildSessionContextPrompt({
            brief: thread.contextBrief,
            origin: thread.contextBriefOrigin,
            ageDays: topicAgeInDays(thread.contextBriefTopicAt),
          }),
        ]
      : []),
    ...(thread?.kind === "session"
      ? [
          thread.technique
            ? buildSessionSystemPrompt(thread.technique)
            : buildGenericSessionSystemPrompt(thread.title ?? "Practice Session"),
        ]
      : []),
    ...(intakeOpen && !isSessionThread
      ? [
          buildIntakeSystemPrompt({
            covered: intake.notes.map((note) => note.topic),
            name: intake.name,
          }),
        ]
      : []),
    // Background, so it sits with the other context briefs and below the
    // persona — but above the directives, which are instructions for this
    // turn specifically and have to stay closest to the model's attention.
    ...(compactedHistory ? [buildCompactedHistoryPrompt(compactedHistory)] : []),
    ...(crisisSignal ? [CRISIS_SYSTEM_DIRECTIVE] : []),
    ...(thisTurnIsTopicShift && thread?.kind !== "session" ? [buildTopicShiftMarkerPrompt()] : []),
    ...(thisTurnShouldSuggest && thread?.kind !== "session" ? [buildSuggestionSignalDirective()] : []),
  ].join("\n\n");

  // `runStreamText` reserves the turn's estimated cost (`reserveCredits`,
  // awaited before any provider call) before touching the provider —
  // `canUseLlm` above and `reserveCredits` now gate on the exact same thing
  // (any positive balance, see `reserveCredits`'s doc comment), so in the
  // common single-request case this reservation can't fail here: the coarse
  // check above already proved the balance was positive moments earlier.
  // What it still guards against is the race the coarse check can't see —
  // another request from the same profile spending the last of the balance
  // in between the two checks — and that failure has to land exactly like
  // the coarse one does: a durable `tool-upgrade_required` card plus the
  // structured `usage_limit` result route.ts turns into a graceful 402,
  // never an uncaught throw that becomes a bare 500 the client can't do
  // anything useful with. Safe to catch here specifically because
  // `reserveCredits` is awaited before `streamText` is ever called (see
  // `runStreamText`'s own doc comment) — a rejection here means nothing was
  // sent to the model and nothing has streamed to the client, so downgrading
  // cleanly to a JSON response is exactly as safe as the coarse check's
  // early return above.
  let result: Awaited<ReturnType<typeof runStreamText>>;
  try {
    result = await runStreamText({
      userId,
      profileId,
      feature,
      system,
      messages: await convertToModelMessages(budgeted.messages),
      tools,
      stopWhen: [stepCountIs(CHAT_MAX_STEPS), withinDeadline(CHAT_STEP_DEADLINE_MS)],
      // What the reservation is priced against. The prompt is most of a chat
      // turn's bill and used to be estimated at zero, so the gate that is meant
      // to stop an unaffordable call was only ever looking at the reply.
      // `system` and the tool schemas ride along in the same request as the
      // messages, so they're counted too.
      estimatedInputTokens:
        budgeted.estimatedTokens + estimateTokens({ role: "system", parts: [system] }),
      expectedSteps: CHAT_EXPECTED_STEPS,
      turnId,
      defer,
      // Output-side half of the crisis-safety backstop: on a crisis-flagged
      // turn, CRISIS_SYSTEM_DIRECTIVE tells the model to lead with hotline
      // resources, but nothing previously verified it actually did. This
      // transform inspects the turn's full reply as it streams and, only if
      // the expected resources are missing, deterministically appends them
      // before the stream's `finish` event — i.e. before the turn is done
      // being sent to the user, not just before it's persisted. See
      // ../safety/crisis-compliance-transform.ts for how/why this runs
      // upstream of both onFinish and the HTTP response.
      experimentalTransform: crisisSignal ? createCrisisComplianceTransform() : undefined,
      onFinish: async (event) => {
        const assistantParts = buildAssistantParts(
          event.content as readonly { type: string; [key: string]: unknown }[],
        );

        // Belt-and-suspenders: independently re-check what's actually about
        // to be persisted, rather than assuming the stream transform above
        // ran (or that a future change to it, or to the AI SDK's internal
        // stream-to-content aggregation, keeps working exactly as verified
        // today). Cheap and idempotent — a reply the transform already
        // patched is already compliant, so this is a no-op for it.
        if (crisisSignal) {
          crisisCompliance.failed = patchAssistantPartsForCrisisCompliance(assistantParts);
          if (crisisCompliance.failed) {
            // Loud on purpose. The reply the user got is compliant either way —
            // the transform and this patch both saw to that — but a model
            // ignoring the crisis directive is a prompt/model problem someone
            // needs to look at, and it used to leave no trace at all.
            console.error(
              `[chat] crisis directive not followed — hotline resources appended for turn ${turnId ?? "(untracked)"}`,
            );
          }
        }

        // Belt-and-suspenders for the suggestion signal, same posture as the
        // crisis-compliance check above: don't just trust that the directive
        // worked, verify what the turn actually did. Unlike crisis
        // compliance, there's no server-side patch to apply here — inventing
        // a technique or forcing a tool call would violate "look things up
        // before offering them" — so this only ever logs.
        //
        // Logged for every turn the gate was *evaluated* on, not only the ones it
        // fired on. That's the widening from `SuggestionSignalEvent`, and it's
        // what makes the threshold tunable: a table containing only the turns
        // that fired can never answer "is this threshold too low", because the
        // turns that didn't fire are exactly the comparison. The gate's own
        // inputs and the policy version ride along, so a change is a filter on a
        // version rather than a guess at which day it landed.
        if (gateSnapshot && suggestionPolicy) {
          const snapshot = gateSnapshot;
          const policy = suggestionPolicy;
          const suppressedReason = suggestionSuppressedReason;
          const classifierRan = suggestionGateCleared;
          const { complied, searchedButNoMatch } = thisTurnShouldSuggest
            ? suggestionComplianceFromParts(assistantParts)
            : { complied: false, searchedButNoMatch: false };

          defer(async () => {
            try {
              await prisma.suggestionGateEvent.create({
                data: {
                  profileId,
                  threadId: activeThread.id,
                  turnId,
                  persistence: snapshot.persistence,
                  peakProximity: snapshot.peakProximity,
                  turnProximity: snapshot.turnProximity,
                  qualifyingTurns: snapshot.qualifyingTurns,
                  windowTurns: snapshot.windowTurns,
                  probeMs: snapshot.probeMs,
                  policyVersion: policy.version,
                  classifierRan,
                  classifierVerdict: classifierRan ? thisTurnShouldSuggest : null,
                  suppressedReason,
                  complied,
                  searchedButNoMatch,
                },
              });
            } catch (err) {
              console.error("[chat] failed to log suggestion gate event", err);
            }
          });
        }

        // Only the assistant side is written here now — the user's message went
        // in before the model call (see `appendUserTurn` above), so a turn that
        // fails between the two leaves the question on the thread rather than
        // erasing both halves.
        defer(async () => {
          try {
            await prisma.$transaction([
              prisma.chatMessage.create({
                data: {
                  threadId: activeThread.id,
                  role: "assistant",
                  parts: assistantParts as unknown as Prisma.InputJsonValue,
                },
              }),
              prisma.chatThread.update({
                where: { id: activeThread.id },
                data: { updatedAt: new Date() },
              }),
            ]);
          } catch (err) {
            console.error("[chat] failed to persist the assistant reply", err);
          }
        });

        defer(() => refreshFormulationIfStale({ userId }));

        if (thread?.kind === "session" && !thread.titleRefined) {
          const totalMessagesAfterTurn = previousMessages.length + (message.role === "user" ? 2 : 1);
          if (totalMessagesAfterTurn >= SESSION_RETITLE_AFTER_MESSAGES) {
            defer(async () => {
              try {
                const transcript = [
                  ...previousMessages.map((m) => ({ role: m.role, parts: m.parts })),
                  ...(message.role === "user" ? [{ role: message.role, parts: message.parts }] : []),
                  { role: "assistant", parts: assistantParts },
                ];
                const title = await generateSessionTitle({ userId, messages: transcript });
                if (title) {
                  await refineSessionThreadTitle(userId, activeThread.id, title);
                }
              } catch (err) {
                console.error("[chat] failed to refine session title", err);
              }
            });
          }
        }
      },
    });
  } catch (err) {
    if (!(err instanceof UsageLimitError)) throw err;

    // Same card, same structured result as the coarse `canUseLlm` check
    // above — the only difference is the user's own turn is already durably
    // persisted here (`appendUserTurn` ran long before this point), so unlike
    // that branch there's no message to stash for a client-side resend and
    // no `alreadyBlocked` de-dup to consider: a genuinely new turn precedes
    // every one of these, so a fresh card each time is correct, not spam.
    const periodEnd = entitlements.periodEnd?.toISOString() ?? null;
    const currentSubscription = await prisma.subscription.findUnique({
      where: { profileId },
      select: { tier: { select: { credits: true } } },
    });
    const currentPlanCredits = currentSubscription?.tier.credits ?? null;
    const returnPath =
      thread?.kind === "session" ? `/sessions/${activeThread.slug ?? activeThread.id}` : "/";

    await prisma.$transaction([
      prisma.chatMessage.create({
        data: {
          threadId: activeThread.id,
          role: "assistant",
          parts: [
            {
              type: "tool-upgrade_required",
              toolCallId: `usage-limit-${activeThread.id}-${Date.now()}`,
              state: "output-available",
              input: {},
              output: { periodEnd, returnPath, currentPlanCredits },
            },
          ] as unknown as Prisma.InputJsonValue,
        },
      }),
      prisma.chatThread.update({ where: { id: activeThread.id }, data: { updatedAt: new Date() } }),
    ]);

    return { type: "usage_limit", periodEnd, currentPlanCredits };
  }

  return {
    type: "success",
    threadId: activeThread.id,
    threadSlug: activeThread.slug,
    topicShift: thisTurnIsTopicShift,
    topicShiftVerdict,
    result,
  };
}
