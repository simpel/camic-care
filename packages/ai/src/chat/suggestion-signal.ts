import "server-only";
import { z } from "zod";
import type { SuggestionPolicy } from "@repo/db";
import { buildTranscript, type TranscriptMessage } from "../summaries";
import { runGenerateObject, type Defer } from "../run-llm";

/**
 * Decides whether the main thread should be nudged to reach for a coping
 * technique or practice session — as **consensus across the current topic
 * window**, not a single message. A single-turn prompt bullet is exactly
 * what already failed in production: the model can simply not reach for
 * `techniques_search` on any given turn, with nothing else checking whether
 * it should have.
 *
 * Three layers, cheapest first (the same cascade shape `topic_shift` and
 * crisis-detection already use in this codebase):
 * 1. `detectAffectSignal` — deterministic, zero-cost, every user turn. Reads
 *    the *shape* of what's being said (sadness, worry, being stuck),
 *    **never a topic/subject word list** — this is what keeps it
 *    topic-agnostic. A finite list of topics ("sleep", "work", ...) can
 *    never cover what someone might actually be going through; a finite
 *    list of affect/help-seeking *shapes* is a fundamentally smaller,
 *    more tractable problem, the same way crisis-detection's keyword list
 *    works regardless of what the crisis is *about*.
 * 2. `computeWindowSignalScore` / `clearsSuggestionGate` — deterministic,
 *    zero-cost, every user turn. Persistence (how much of the window
 *    qualified) + diversity (how many distinct categories showed up) scored
 *    over the window, not the single latest message — the "Peak +
 *    Accumulation" pattern: a lone ambiguous turn shouldn't fire this, and
 *    neither should naive averaging quietly dilute a real multi-turn signal
 *    down to noise.
 * 3. `classifySuggestionRelevance` — the one LLM call, spent only once the
 *    cheap gate above has already cleared (FrugalGPT-style cascade: cheap
 *    signal decides whether the expensive judgment is worth making).
 */

export type AffectCategory =
  | "low_mood"
  | "anxiety_worry"
  | "decision_conflict"
  | "overwhelm_stress"
  | "interpersonal_conflict";

/**
 * Curated, non-exhaustive affect/help-seeking phrasings — deliberately
 * about *shape* (sadness, worry, feeling stuck, conflict) rather than any
 * subject. Same maintenance convention as
 * `../safety/crisis-detection.ts`'s `CRISIS_PATTERNS`: add phrases here,
 * keep patterns lowercase (input is lowercased before testing), favor
 * recall over precision — a missed suggestion moment is the failure mode
 * this feature exists to close, and an occasional unnecessary classifier
 * call (§3 above) is cheap.
 */
const AFFECT_SIGNAL_PATTERNS: Record<AffectCategory, readonly RegExp[]> = {
  low_mood: [
    /\bsad\b/,
    /\b(?:feeling|feel) down\b/,
    /\bdepress(?:ed|ing)?\b/,
    /\bhopeless\b/,
    /\bempty\b/,
    /\bnumb\b/,
    /\bnot sure (?:this|it) was a good (?:move|idea|decision)\b/,
    /\bregret/,
    /\bworthless\b/,
    /\bmiserable\b/,
  ],
  anxiety_worry: [
    /\banxious\b/,
    /\banxiety\b/,
    /\bworried\b/,
    /\bworry(?:ing)?\b/,
    /\bnervous\b/,
    /\bpanick(?:y|ing)?\b/,
    /\bscared\b/,
    /\bafraid\b/,
    /\bon edge\b/,
    /\bcan'?t (?:stop|relax|switch off)\b/,
    /\bdread(?:ing)?\b/,
  ],
  decision_conflict: [
    /\bnot sure (?:if|whether) i\b/,
    /\bsecond[-\s]?guess/,
    /\bdon'?t know what to do\b/,
    /\bshould i have\b/,
    /\bmight have (?:made a mistake|underestimated|overestimated)\b/,
    /\bwrong (?:move|decision|choice)\b/,
    /\bwas (?:this|that|it) a (?:good|bad) (?:move|idea|decision)\b/,
  ],
  overwhelm_stress: [
    /\boverwhelmed\b/,
    /\bstressed\b/,
    /\bstress(?:ful)?\b/,
    /\bcan'?t (?:cope|handle it|keep up)\b/,
    /\btoo much\b/,
    /\bexhausted\b/,
    /\bburnt? ?out\b/,
    /\bfalling apart\b/,
  ],
  interpersonal_conflict: [
    /\bfight(?:ing)? with\b/,
    /\bargu(?:ment|ing) with\b/,
    /\bmad at me\b/,
    /\bblame\b/,
    /\bdisappointed in me\b/,
    /\bfeel (?:judged|criticized)\b/,
    /\bwill say it'?s my fault\b/,
  ],
};

/**
 * Which affect categories (if any) `rawText` matches — pure, deterministic,
 * no I/O, so it's cheap to run on every inbound user turn. Mirrors
 * `../safety/crisis-detection.ts`'s `detectCrisisSignal` shape, at a
 * materially lower and non-alarming bar: this is about "might a technique
 * help," not "is this person at risk."
 */
export function detectAffectSignal(rawText: string): AffectCategory[] {
  if (!rawText) return [];
  const normalized = rawText
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ");
  const hits: AffectCategory[] = [];
  for (const category of Object.keys(AFFECT_SIGNAL_PATTERNS) as AffectCategory[]) {
    if (AFFECT_SIGNAL_PATTERNS[category].some((re) => re.test(normalized))) {
      hits.push(category);
    }
  }
  return hits;
}

export type WindowSignalScore = {
  /** Fraction of `userTurnTexts` that matched at least one category. */
  persistence: number;
  /** Count of distinct categories seen across the whole window. */
  diversity: number;
  qualifyingTurns: number;
  /** How many user turns the window held. Recorded alongside the rest on
   * `SuggestionGateEvent` because `persistence` is a ratio: without its
   * denominator, one qualifying turn out of one is indistinguishable from four
   * out of four, and those are very different evidence for an offer. */
  windowTurns: number;
};

/**
 * Persistence + diversity over the current topic window's user turns (the
 * "Peak + Accumulation" pattern) — deliberately not a single-message check
 * and not a naive average, either: a naive average of per-turn scores
 * converges toward the per-turn score regardless of turn count, which would
 * make a long, genuinely persistent pattern score no differently than one
 * ambiguous turn. Persistence and diversity are tracked separately instead.
 */
export function computeWindowSignalScore(userTurnTexts: readonly string[]): WindowSignalScore {
  const categoriesSeen = new Set<AffectCategory>();
  let qualifyingTurns = 0;
  for (const text of userTurnTexts) {
    const hits = detectAffectSignal(text);
    if (hits.length > 0) {
      qualifyingTurns++;
      hits.forEach((category) => categoriesSeen.add(category));
    }
  }
  return {
    persistence: userTurnTexts.length > 0 ? qualifyingTurns / userTurnTexts.length : 0,
    diversity: categoriesSeen.size,
    qualifyingTurns,
    windowTurns: userTurnTexts.length,
  };
}

/** The thresholds for spending the one LLM classifier call below.
 *
 * These used to be the module constants 0.4 / 2 / 2, which meant nothing could
 * fire before a second qualifying turn had arrived. They now come from
 * `SuggestionPolicy` (`@repo/db`), editable from `/admin/suggestions`, because
 * "offer early and often" is a stance to be tuned by watching what the gate
 * actually does to real conversations — not a constant to redeploy. The seeded
 * defaults are 0.3 / 1 / 1, so one qualifying turn now clears it.
 *
 * The structure is unchanged: either persistence clearing its own bar with
 * enough qualifying turns, or diversity alone reaching enough distinct
 * categories. Still deliberately in favour of recall — a missed suggestion
 * moment is the failure mode this feature exists to close, and an occasional
 * unnecessary classifier call is cheap. What guards the *other* side of that
 * trade is no longer the threshold but `Technique.proactiveTier`: firing on
 * thin signal is safe because a thin-signal search can only return techniques
 * marked safe to surface unprompted. */
export type SuggestionGateThresholds = Pick<
  SuggestionPolicy,
  "minPersistence" | "minQualifyingTurns" | "minDiversity"
>;

export function clearsSuggestionGate(
  score: WindowSignalScore,
  thresholds: SuggestionGateThresholds,
): boolean {
  return (
    (score.persistence >= thresholds.minPersistence &&
      score.qualifyingTurns >= thresholds.minQualifyingTurns) ||
    score.diversity >= thresholds.minDiversity
  );
}

/** How much of the current topic window reaches the relevance classifier.
 *
 * The deterministic layers above it read the whole window — persistence and
 * category diversity are properties of the window as a whole. This layer only
 * judges whether an offer fits what's being said now, so it gets the tail,
 * and its cost stops scaling with how long the topic has run. */
const SUGGESTION_CONTEXT_MESSAGES = 8;

/** Wall-clock ceiling on the one paid layer of the cascade. It runs inline on
 * a user's turn and fails open, so a hung provider must cost a missed
 * suggestion rather than the reply itself. */
const SUGGESTION_TIMEOUT_MS = 4_000;

const SuggestionRelevanceSchema = z.object({
  shouldSuggest: z
    .boolean()
    .describe(
      "True only if proactively offering a coping technique or a focused practice session " +
        "would genuinely help this person right now, based on this window of conversation. " +
        "False for ordinary logistics/planning help, factual questions, small talk, or a " +
        "mood already being adequately handled by the conversation itself.",
    ),
});

const SYSTEM_PROMPT =
  "You judge whether a self-guided therapy-technique app should proactively offer the user " +
  "a coping technique or a focused practice session, based on a window of their recent " +
  "conversation. Be conservative: only true when the person's own words suggest real " +
  "benefit from a technique or session right now — not for a request already being met by " +
  "ordinary conversation, not for practical/logistical help, and not for content with no " +
  "emotional weight.";

function buildPrompt(windowTranscript: string): string {
  return [
    "Recent conversation window:",
    windowTranscript,
    "",
    "Would proactively offering a coping technique or a focused practice session genuinely " +
      "help this person right now? Answer false if they're already being helped by ordinary " +
      "conversation, asking for practical help, or the topic has no real emotional weight. " +
      "Answer true only when what they've described suggests real benefit from a technique " +
      "or session.",
  ].join("\n");
}

/**
 * The one LLM call behind the suggestion signal — only ever invoked after
 * `clearsSuggestionGate` has already fired, never on every turn. Scoped to
 * the same current-topic-window messages `topic_shift` already computes
 * (`getCurrentTopicBoundary`, `packages/db/src/queries/sessions.ts`), so
 * the two features share one notion of "window" rather than each defining
 * their own. Fails closed on the caller's side — this only ever throws, it
 * never itself swallows an error into `false`.
 */
export async function classifySuggestionRelevance(opts: {
  userId: string;
  /** Passed straight to `run-llm` so it doesn't re-resolve a profile the
   * caller already has. */
  profileId?: string;
  /** Correlation id for the chat turn this classifier is running for. */
  turnId?: string;
  windowMessages: TranscriptMessage[];
  defer?: Defer;
}): Promise<boolean> {
  // Only the tail of the window is sent, the way `classifyTopicShift` trims
  // to TOPIC_SHIFT_CONTEXT_MESSAGES. This used to send the whole window, so
  // the prompt — and the latency it adds to a user's turn — grew with the
  // length of the topic. The question is whether *this stretch* of the
  // conversation calls for an offer, and the recent turns are what answer it;
  // the deterministic layers upstream already read the full window for
  // persistence and diversity, which is the part that genuinely needs all of
  // it.
  const transcript = buildTranscript(
    opts.windowMessages.slice(-SUGGESTION_CONTEXT_MESSAGES),
  );
  if (!transcript) return false;

  const { shouldSuggest } = await runGenerateObject({
    userId: opts.userId,
    profileId: opts.profileId,
    turnId: opts.turnId,
    feature: "technique_suggestion",
    schema: SuggestionRelevanceSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt(transcript),
    defer: opts.defer,
    timeoutMs: SUGGESTION_TIMEOUT_MS,
  });
  return shouldSuggest;
}

type MessageLike = { role: string; parts: unknown };

type ToolPart = { type: string; state?: unknown; output?: unknown };

function isToolPart(part: unknown, toolType: string): part is ToolPart {
  return (
    part !== null &&
    typeof part === "object" &&
    "type" in part &&
    (part as { type: unknown }).type === toolType
  );
}

/** Whether a persisted `tool-techniques_search` part actually resolved. A
 * call still in flight in a stored partial turn (or one that errored) never
 * rendered a card, so it never offered anything. */
function searchCompleted(part: ToolPart): boolean {
  return part.state === "output-available";
}

function assistantPartsIn(m: MessageLike): unknown[] {
  return m.role === "assistant" && Array.isArray(m.parts) ? m.parts : [];
}

/**
 * True when a suggestion has actually been *made* somewhere in this window,
 * i.e. a `techniques_search` card was rendered into it. This is the
 * hysteresis check that stops the classifier from re-firing every turn once
 * a topic has already gotten an offer ("one proactive offer per
 * window/topic," mirroring the proactive-suggestion-design research's
 * cooldown-after-offer rule).
 *
 * An empty-handed search counts, which it deliberately didn't before. Back
 * when the model could open a session itself, a search with no matches had
 * offered the user nothing they could act on, so the directive stayed free
 * to fire again. The search card now always carries a general-session option
 * alongside whatever matched (`tools.ts`), so *any* search puts a real,
 * tappable offer on screen — and asking again a turn later would be pushing
 * a second offer at someone who hasn't answered the first.
 *
 * A session start is no longer part of this check because a session is no
 * longer something a turn can do: it's a tap on the card this already
 * counts, so counting it again would only ever be counting the same offer
 * twice.
 *
 * Derived from data `execute.ts` already has loaded (the window's own
 * messages) rather than new state to track and keep in sync.
 */
export function suggestionAlreadyOfferedInWindow(windowMessages: readonly MessageLike[]): boolean {
  return windowMessages.some((m) =>
    assistantPartsIn(m).some(
      (part) => isToolPart(part, "tool-techniques_search") && searchCompleted(part),
    ),
  );
}
