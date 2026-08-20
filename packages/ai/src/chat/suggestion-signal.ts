import "server-only";
import { z } from "zod";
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
  };
}

/** Cheap-gate thresholds for spending the one LLM classifier call below —
 * tunable, deliberately conservative in favor of recall (see this file's
 * top doc comment). Either persistence clearing its own bar with enough
 * qualifying turns, or diversity alone reaching a couple of distinct
 * categories, is enough to justify the one classification call. */
const MIN_PERSISTENCE_RATIO = 0.4;
const MIN_QUALIFYING_TURNS = 2;
const MIN_DIVERSITY = 2;

export function clearsSuggestionGate(score: WindowSignalScore): boolean {
  return (
    (score.persistence >= MIN_PERSISTENCE_RATIO && score.qualifyingTurns >= MIN_QUALIFYING_TURNS) ||
    score.diversity >= MIN_DIVERSITY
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

/** Result count from a persisted `tool-techniques_search` part, or `null`
 * when the call never resolved to an output array (still in-flight in a
 * stored partial turn, or errored) — both functions below treat `null` as
 * "no completed search", never as a match. */
function searchResultCount(part: ToolPart): number | null {
  if (part.state !== "output-available") return null;
  return Array.isArray(part.output) ? part.output.length : null;
}

function assistantPartsIn(m: MessageLike): unknown[] {
  return m.role === "assistant" && Array.isArray(m.parts) ? m.parts : [];
}

/**
 * True when a suggestion has actually been *made* somewhere in this
 * window — a session was started, or a technique search came back with a
 * real match (search-and-mention is how the model offers a technique in
 * prose before necessarily calling sessions_start — see
 * CHAT_SYSTEM_PROMPT's "offer it or start it via sessions_start"). This is
 * the hysteresis check that stops the classifier from re-firing every turn
 * once a topic has already gotten an offer ("one proactive offer per
 * window/topic," mirroring the proactive-suggestion-design research's
 * cooldown-after-offer rule).
 *
 * Deliberately does **not** count an empty-handed search as an offer —
 * nothing was actually offered, so the directive stays free to fire again
 * once the user has said more. See `emptySearchAlreadyAttemptedInWindow`,
 * the companion deterministic floor `sessions_start`'s tool-level gate
 * checks before it will accept a generic fallback in an offer's place.
 *
 * Derived from data `execute.ts` already has loaded (the window's own
 * messages) rather than new state to track and keep in sync.
 */
export function suggestionAlreadyOfferedInWindow(windowMessages: readonly MessageLike[]): boolean {
  return windowMessages.some((m) =>
    assistantPartsIn(m).some((part) => {
      if (isToolPart(part, "tool-sessions_start")) return true;
      if (isToolPart(part, "tool-techniques_search")) return (searchResultCount(part) ?? 0) > 0;
      return false;
    }),
  );
}

/**
 * True when this window already contains a `techniques_search` call that
 * resolved with zero results. This is the deterministic bar
 * `sessions_start`'s tool-level gate (`tools.ts`) requires before it will
 * accept a generic (no `techniqueSlug`) session while the suggestion
 * directive is active — generic-as-last-resort enforced by the tool
 * itself, not left to the model's own read of "nothing fits" in the same
 * turn it decided that. Because this only ever looks at *persisted* prior
 * turns, clearing it takes at least one full turn where the model asked
 * the user for more instead of falling back immediately.
 */
export function emptySearchAlreadyAttemptedInWindow(windowMessages: readonly MessageLike[]): boolean {
  return windowMessages.some((m) =>
    assistantPartsIn(m).some(
      (part) => isToolPart(part, "tool-techniques_search") && searchResultCount(part) === 0,
    ),
  );
}

/** The refusal `sessions_start` (`tools.ts`) returns when
 * `blockGenericSessionForSuggestionDirective` blocks a generic session —
 * exported alongside the decision so a case checking one has the exact
 * text the other returns, rather than a hand-copied duplicate. */
export const GENERIC_SESSION_BLOCKED_MESSAGE =
  "Not yet — this needs a real search first (techniques_search) with what's been " +
  "described so far. If it comes back empty, don't retry this call immediately: ask " +
  "for a concrete detail (a specific situation, thought, or moment) and keep going for " +
  "as many rounds as that's genuinely still surfacing something new — sometimes one " +
  "follow-up is enough, sometimes it takes several. A generic session becomes available " +
  "once a search has come up empty here, but only reach for it once asking has actually " +
  "stopped helping, not the instant it's technically allowed.";

/**
 * The gate itself, pulled out as a pure function so it's unit-testable
 * without constructing the whole chat tool set (`buildChatTools` pulls in
 * `@repo/db/queries` and `@repo/billing` at module load) — `tools.ts`'s
 * `sessions_start.execute` just calls this and returns its result as-is
 * when non-null.
 *
 * Only ever a floor, not a target: blocks the zero-effort case (jumping to
 * generic in the very first turn, with no search attempted yet in this
 * window), never anything past it. Once a real search has come back empty
 * once, this returns `null` — how many rounds of asking happen before the
 * model actually reaches for a generic session is its own judgment call,
 * not something this gate paces out. Never applies outside a
 * suggestion-signal turn or when a real `techniqueSlug` was given — an
 * explicit "let's just do something, no need to look it up" request, or a
 * real technique match, is untouched.
 */
export function blockGenericSessionForSuggestionDirective(opts: {
  hasTechniqueSlug: boolean;
  suggestionDirectiveActive: boolean;
  emptySearchAlreadyInWindow: boolean;
}): string | null {
  if (opts.hasTechniqueSlug || !opts.suggestionDirectiveActive || opts.emptySearchAlreadyInWindow) {
    return null;
  }
  return GENERIC_SESSION_BLOCKED_MESSAGE;
}
