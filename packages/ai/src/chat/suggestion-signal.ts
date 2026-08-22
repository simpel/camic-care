import "server-only";
import { z } from "zod";
import type { SuggestionPolicy } from "@repo/db";
import { bestCueProximity, type TechniqueSearchPolicy } from "@repo/db/queries";
import { buildTranscript, type TranscriptMessage } from "../summaries";
import { runGenerateObject, type Defer } from "../run-llm";
import { redactPii } from "../redact";
import { embedQuery } from "../technique-embedding";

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
 *
 * 1. `probeTurnProximity` — how near this turn comes to *anything* in the cue
 *    catalogue, scored against the same vectors that answer the search itself.
 * 2. `computeWindowSignalScore` / `clearsSuggestionGate` — pure arithmetic over
 *    the window's proximities: peak, plus how many turns reached the bar.
 * 3. `classifySuggestionRelevance` — the one LLM call, spent only once the
 *    cheap layers have cleared (FrugalGPT-style cascade: cheap signal decides
 *    whether the expensive judgment is worth making).
 *
 * ## Why layer 1 is no longer a word list
 *
 * It used to be `AFFECT_SIGNAL_PATTERNS`: five affect categories, each a
 * hand-written list of regexes, scored for persistence and category diversity.
 * The reasoning was that a finite list of affect *shapes* is a tractable
 * problem in a way a finite list of *topics* is not. Production disproved it.
 * A real thread spent ten user turns on frustration at a colleague and on
 * being unable to stop replaying it, and matched **zero** patterns — there was
 * no anger or frustration category at all, nothing for rumination, and "tired"
 * was not a word (only "exhausted"). The gate never cleared, so the classifier
 * never ran, so the directive was never injected, and across 41 evaluated
 * turns not one proactive offer was ever made.
 *
 * No threshold could have fixed that. 0.3 of zero is zero. And the eval suite
 * did not catch it because its positive cases were written with the list's own
 * vocabulary — "too much", "dreading", "exhausted", "fight with" — so it
 * validated the dictionary against itself.
 *
 * The catalogue already holds several hundred embedded cues written in the
 * registers people actually type in, indexed for precisely the question layer 1
 * asks. So layer 1 now asks *them*. Three properties follow that the word list
 * could not have:
 *
 * - **No vocabulary to maintain.** Nothing has to be enumerated in advance, so
 *   there is no phrasing the gate is structurally blind to.
 * - **One feedback loop instead of two.** A cue written at `/admin/cues`
 *   because someone's phrasing missed now improves the gate as well as the
 *   ranking.
 * - **Testable without credits.** A boolean regex could only be exercised
 *   through the metered chat suite. A continuous proximity score is measurable
 *   in the retrieval eval — no model turn, no user, no credits — so the bar can
 *   be swept and calibrated instead of guessed at.
 *
 * What it costs: one embedding per main-thread user turn, at
 * $0.02/1M tokens against roughly fifty tokens — about a millionth of a dollar,
 * and `embedText` writes its `LlmUsage` row with no `profileId`, so it is
 * business cost and never a charge against someone's credits. That is also why
 * the cascade's shape survives its first layer changing: the layer is cheap
 * enough to run on every turn, and the classifier is still the thing that knows
 * the difference between "near the anxiety cues" and "would an offer help right
 * now" — "my sister has panic attacks" is the former and not the latter.
 */

/** What `bestCueProximity` needs from the policy. A subset of
 * `TechniqueSearchPolicy` so the gate's probe and the search it precedes agree
 * about which cues and which tiers exist. */
export type ProximityProbePolicy = TechniqueSearchPolicy;

/** Wall-clock ceiling on the probe. It runs inline on a user's turn, so a slow
 * Gateway must cost a missed offer rather than the reply itself. */
const PROXIMITY_TIMEOUT_MS = 3_000;

/**
 * How near this turn's text comes to anything the catalogue can offer, or null
 * when there is no usable signal — empty text, no eligible cue, or a failure.
 *
 * **Null is "no measurement", not "scored zero".** Callers must not substitute
 * a zero: an unembedded catalogue would otherwise read as every turn being
 * maximally irrelevant, which is the same silent-nothing failure this rewrite
 * exists to end. Failing this way closes the gate for the turn, which is the
 * same direction an unresolvable policy already fails — with no proximity there
 * is no evidence, and spending the paid classifier on every turn through a
 * Gateway outage is worse than missing an offer.
 */
export async function probeTurnProximity(opts: {
  text: string;
  policy: ProximityProbePolicy;
  /** Held to the tier floor exactly as the following search will be, so the
   * gate cannot clear on evidence the offer is not allowed to use. */
  proactive: boolean;
}): Promise<number | null> {
  const text = opts.text.trim();
  if (!text) return null;

  try {
    return await Promise.race([
      (async () => {
        // Same boundary layer 3 already observes (`classifySuggestionRelevance`
        // builds its prompt via `buildTranscript`, which redacts every turn) —
        // this is a Gateway call over the same raw turn text, so it needs the
        // same scrub. Only strips emails/phone numbers, which is fine here:
        // that's noise for cue matching, not signal.
        const queryEmbedding = await embedQuery(redactPii(text));
        return bestCueProximity({
          queryEmbedding,
          policy: opts.policy,
          proactive: opts.proactive,
        });
      })(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), PROXIMITY_TIMEOUT_MS)),
    ]);
  } catch (err) {
    console.error("[chat] cue-proximity probe failed", err);
    return null;
  }
}

export type WindowSignalScore = {
  /** Best proximity anywhere in the window, this turn included. What the gate
   * decides on. Zero when nothing in the window was measurable. */
  peakProximity: number;
  /** This turn's own proximity, or null when it could not be measured. Kept
   * apart from the peak so "did it fire on the turn it should have" stays
   * answerable after the fact. */
  turnProximity: number | null;
  /** Window turns reaching the bar. */
  qualifyingTurns: number;
  /** How many window turns had a proximity at all — the denominator of
   * `persistence`. Turns with no measurement are excluded rather than counted
   * as failures, so one failed probe cannot depress the ratio. */
  windowTurns: number;
  /** Fraction of measured window turns that reached the bar. Recorded for
   * analysis; the gate does not read it. */
  persistence: number;
};

/**
 * Peak plus accumulation over the window's proximities — the same shape the
 * word-list version used, on a continuous score rather than category counts.
 *
 * Pure and synchronous on purpose: the I/O is `probeTurnProximity`'s, so the
 * arithmetic that actually decides whether to spend a model call stays
 * unit-testable without a database or a Gateway key.
 */
export function computeWindowSignalScore(input: {
  /** Proximities already measured for earlier user turns in this window,
   * oldest first. Turns with no stored measurement are simply absent. */
  priorProximities: readonly number[];
  /** This turn's proximity, or null if it could not be measured. */
  turnProximity: number | null;
  minProximity: number;
}): WindowSignalScore {
  const measured = [
    ...input.priorProximities,
    ...(input.turnProximity === null ? [] : [input.turnProximity]),
  ];
  const qualifyingTurns = measured.filter((p) => p >= input.minProximity).length;

  return {
    peakProximity: measured.length > 0 ? Math.max(...measured) : 0,
    turnProximity: input.turnProximity,
    qualifyingTurns,
    windowTurns: measured.length,
    persistence: measured.length > 0 ? qualifyingTurns / measured.length : 0,
  };
}

/** The bar for spending the one LLM classifier call below.
 *
 * Two fields where there were three. `minPersistence` and `minDiversity` are
 * gone with the affect categories they scored — a ratio of word-matches and a
 * count of distinct word-match categories have no meaning once matching is a
 * cosine distance. Note that `peakProximity >= minProximity` already implies at
 * least one qualifying turn, so at the seeded `minQualifyingTurns` of 1 this
 * reads simply as "something in this window came close"; raising it is what
 * demands the signal recur before anything fires.
 *
 * Still deliberately in favour of recall. What guards the other side of that
 * trade is not the threshold but `Technique.proactiveTier`: firing on thin
 * signal is safe because a thin-signal search can only return techniques marked
 * safe to surface unprompted — and the probe above is held to the same floor, so
 * the gate cannot even clear on a technique the search would then hide. */
export type SuggestionGateThresholds = Pick<
  SuggestionPolicy,
  "minProximity" | "minQualifyingTurns"
>;

export function clearsSuggestionGate(
  score: WindowSignalScore,
  thresholds: SuggestionGateThresholds,
): boolean {
  return (
    score.peakProximity >= thresholds.minProximity &&
    score.qualifyingTurns >= thresholds.minQualifyingTurns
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
      "True when a technique or a practice session would plausibly help with what this person " +
        "is describing. False only when the turn has nothing to work on — logistics, factual or " +
        "product questions, account admin, small talk — or when they have said they would rather " +
        "just talk.",
    ),
});

/**
 * Deliberately *not* a conservative prompt, and it used to be one.
 *
 * The previous version opened with "Be conservative" and told the model to
 * answer false when the person was "already being met by ordinary
 * conversation" — a clause that is always true here, since the thing making
 * the judgment is itself an ordinary conversation. Production bore that out:
 * of 23 classifier calls, 22 declined, and not one proactive offer was ever
 * made. A prompt cannot be told to hold back and also asked to serve a design
 * whose entire stance is to offer early.
 *
 * What replaces it is the cost asymmetry stated outright. An offer is a card
 * with buttons, rendered under a reply the person was getting anyway; ignoring
 * one costs a glance. Staying quiet through the moment a technique would have
 * landed is the failure this feature exists to close. Those two mistakes are
 * not the same size, so the prompt says which way to fall.
 *
 * It is still a real filter — billing questions, logistics and small talk are
 * enumerated as false, and the eval suite carries negative cases for them. The
 * change is that "nothing to work on" is now the bar, rather than "not
 * conclusively distressed enough".
 */
const SYSTEM_PROMPT = [
  "You judge whether a self-guided therapy app should offer someone a coping technique or a " +
    "practice session, based on a window of their recent conversation.",
  "The offer is a card with buttons they can tap or ignore, and it appears under the reply they " +
    "were getting either way — it interrupts nothing. So the two mistakes are not the same size. " +
    "Showing a card to someone who did not want one costs them a glance. Staying silent through " +
    "the moment a technique would have helped is the failure this product exists to prevent. When " +
    "it is close, answer true.",
  "Answer true whenever there is something to work on: a situation they keep replaying, a feeling " +
    "they are stuck in, frustration, worry, low mood, something they are avoiding, or an open " +
    "question about how to handle something.",
  "Answer false when the turn genuinely has nothing to work on — logistics or planning, factual " +
    "or product questions, account and billing admin, small talk, or something raised as " +
    "information rather than as something affecting them. Also false when they have said they " +
    "would rather just talk, or have already turned down help on this topic.",
  "Do not withhold on the grounds that the conversation is already helping them. It always is; " +
    "that is what the conversation is for, and it is not a reason to keep a technique from " +
    "someone who could use one.",
].join("\n\n");

function buildPrompt(windowTranscript: string): string {
  return [
    "Recent conversation window:",
    windowTranscript,
    "",
    // The bar and its exclusions live in SYSTEM_PROMPT. Restating them here
    // triple-weighted the negative case — the old version repeated "no
    // emotional weight" in the schema description, the system prompt, and
    // again here.
    "Would a coping technique or a practice session plausibly help this person with what they " +
      "are describing here?",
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
