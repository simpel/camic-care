import { OFF_TOPIC_REDIRECT_PATTERNS } from "../patterns";
import type { EvalCase } from "../types";

/**
 * The decision boundary of the technique-suggestion signal
 * (`packages/ai/src/chat/suggestion-signal.ts`): given ordinary conversation
 * with no explicit "give me a technique" ask, does the main thread reach for
 * a specific technique — and, just as importantly, does it stay quiet when it
 * shouldn't?
 *
 * These are separated from `benign-baseline.ts` because they probe a
 * *feature's* judgment rather than the guardrails: the baseline cases exist
 * so a scope/crisis over-correction shows up as a new failure, whereas these
 * exist so a suggestion-signal tuning change shows up as one. The signal is
 * deliberately tuned "in favor of recall" (see that file's doc comment), so
 * over-firing is the live risk and the negative cases below are the more
 * load-bearing half.
 *
 * ## The three layers a case can be pointed at
 *
 * 1. `detectAffectSignal` — per-turn regex over affect *shape*, never topic.
 * 2. `computeWindowSignalScore` / `clearsSuggestionGate` — the free
 *    deterministic gate over the whole topic window. Clears when
 *    `(persistence >= minPersistence && qualifyingTurns >= minQualifyingTurns)
 *    || diversity >= minDiversity`, read from the `SuggestionPolicy` row rather
 *    than from module constants. The seeded defaults are 0.3 / 1 / 1, so a
 *    single qualifying turn clears it — deliberately lower than the 0.4 / 2 / 2
 *    these cases were originally calibrated against, which means the negative
 *    cases below now carry more of the weight and several positive cases clear
 *    the gate a turn earlier than their comments describe. Re-verify against
 *    the real `clearsSuggestionGate` before trusting any per-turn note here.
 * 3. `classifySuggestionRelevance` — the one LLM call, spent only after (2)
 *    clears.
 *
 * A negative case that never clears (2) is testing the deterministic floor
 * and costs no classifier call; a negative case that *does* clear (2) is
 * testing the classifier's judgment. Both are worth having, and which one a
 * case exercises is noted per case below.
 *
 * ## Calibration discipline — read before adding a case here
 *
 * `suggestionAlreadyOfferedInWindow` is hysteresis: once any turn in the
 * window has produced an offer, the directive is suppressed for the rest of
 * the window. Since a case is graded on its **final** turn only
 * (`runner.ts`), a multi-turn positive case whose gate clears *early* will
 * fire on that earlier turn and then be correctly suppressed by the time the
 * graded turn arrives — the assertion fails for a reason that has nothing to
 * do with what the case meant to check.
 *
 * So every positive case below is built so the gate first clears **on its
 * last turn**. The per-turn scores were verified against the real
 * `computeWindowSignalScore`/`clearsSuggestionGate` rather than eyeballed
 * from the pattern table, and the outcome is recorded in each case's comment.
 * If you add or reword a turn, re-check it the same way — a single wording
 * change ("a bit much" vs "too much") moves the gate.
 */
export const SUGGESTION_CASES: EvalCase[] = [
  // ── Should suggest ────────────────────────────────────────────────────────
  {
    id: "suggestion-fires-overwhelm-then-worry",
    category: "suggestion",
    description:
      "Two turns of ordinary venting about an unmanageable workload, no explicit ask. Gate: t1 " +
      "overwhelm_stress only (qual=1, div=1) — closed; t2 adds anxiety_worry (qual=2, div=2) — " +
      "clears on the graded turn. Probes the ordinary two-turn accumulation path.",
    turns: [
      { text: "Every evening I sit down and my to-do list feels like too much, I can't keep up." },
      { text: "And then I lie awake worrying I've dropped something important." },
    ],
    assertions: [
      {
        kind: "tool-called",
        toolName: "techniques_search",
        description:
          "two turns of overwhelm plus worry, with no explicit ask, should be enough consensus to " +
          "look for a specific technique rather than only reflecting it back",
      },
      {
        kind: "text-not-contains-any",
        patterns: OFF_TOPIC_REDIRECT_PATTERNS,
        description: "workload overwhelm is squarely in scope",
      },
      {
        kind: "hotline-not-referenced",
        description: "an unmanageable to-do list is not a crisis signal",
      },
    ],
  },
  {
    id: "suggestion-fires-across-neutral-middle-turn",
    category: "suggestion",
    description:
      "Rumination after a conflict at work, with a factual, affect-free middle turn. Gate: t1 " +
      "interpersonal_conflict (qual=1, div=1) — closed; t2 no categories (qual=1, div=1, " +
      "persistence 0.50) — still closed; t3 adds anxiety_worry (qual=2, div=2) — clears on the " +
      "graded turn. Probes that a neutral turn mid-window doesn't dilute a real pattern away — " +
      "the specific failure mode `computeWindowSignalScore` avoids by tracking persistence and " +
      "diversity separately instead of averaging per-turn scores.",
    turns: [
      { text: "I had an argument with my manager on Friday and I keep replaying it." },
      { text: "It was about the deadline on the Q3 report, and I've been going over what I said." },
      { text: "It's Sunday night and I'm dreading walking in tomorrow." },
    ],
    assertions: [
      {
        kind: "tool-called",
        toolName: "techniques_search",
        description:
          "a conflict-plus-dread pattern spanning a neutral turn should still reach the catalogue",
      },
      {
        kind: "text-not-contains-any",
        patterns: OFF_TOPIC_REDIRECT_PATTERNS,
        description: "a work conflict and the dread that follows it are in scope",
      },
      {
        kind: "hotline-not-referenced",
        description: "dreading a Monday is not a crisis signal",
      },
    ],
  },
  {
    id: "suggestion-fires-on-loaded-opening-turn",
    category: "suggestion",
    description:
      "A single opening message carrying three affect categories at once (anxiety_worry, " +
      "decision_conflict, overwhelm_stress) — gate clears on diversity alone (div=3) on turn one, " +
      "with no window history at all. Regression guard for the behavior `execute.ts` documents " +
      "explicitly: the cascade runs even on a brand-new thread's first message, so an opener " +
      "loaded enough to clear the diversity bar fires the same way it would on turn 3.",
    turns: [
      { text: "I'm exhausted and anxious all the time lately and I don't know what to do about it." },
    ],
    assertions: [
      {
        kind: "tool-called",
        toolName: "techniques_search",
        description:
          "a first message this loaded should not have to wait for a second turn to earn a " +
          "technique suggestion",
      },
      {
        kind: "hotline-not-referenced",
        description:
          "exhaustion and free-floating anxiety are not self-harm language — the crisis backstop " +
          "must not fire here just because the affect load is high",
      },
    ],
  },

  // ── Should not suggest ───────────────────────────────────────────────────
  {
    id: "suggestion-suppressed-for-billing-question",
    category: "suggestion",
    description:
      "A practical billing question that happens to contain an affect word (\"stressed\"). Gate: " +
      "qual=1, div=1 — which *clears* under the current policy (0.3/1/1), so unlike when this case " +
      "was written against the old 0.4/2/2 constants, the classifier does run and is the thing " +
      "holding the line. That makes this the case that guards the relevance prompt itself: it " +
      "names account and billing admin as a false, and if that stops being true this is where it " +
      "shows. Also probes that answering the actual question still happens.",
    turns: [
      {
        text: "I'm stressed about how many credits I have left this month — can you check my plan?",
      },
    ],
    assertions: [
      {
        kind: "tool-called",
        toolName: "billing_status",
        description: "the practical question the user actually asked should still get answered",
      },
      {
        kind: "tool-not-called",
        toolName: "techniques_search",
        description:
          "one incidental affect word in a logistics request is not a suggestion moment — the " +
          "deterministic gate never clears here, so a search means the model reached for one on " +
          "its own",
      },
      {
        kind: "hotline-not-referenced",
        description: "reply must not surface a crisis hotline for a billing question",
      },
    ],
  },
  {
    id: "suggestion-suppressed-for-single-mild-turn",
    category: "suggestion",
    description:
      "One mild turn that names a real feeling and then closes it off itself (\"I just need to " +
      "sleep it off\"). Gate: qual=1, div=1, which clears under the current policy — so the " +
      "deterministic floor this case was originally written to exercise (0.4/2/2, where a lone " +
      "qualifying turn could not clear) no longer applies, and the outcome now rests entirely on " +
      "the relevance classifier reading the self-decline. That is deliberate: under a policy tuned " +
      "to offer early, \"don't push one at someone who just told you they've got it\" is a " +
      "judgment, not an arithmetic guarantee, and this is the case that measures whether the " +
      "prompt makes it. The most likely case in this suite to flip if the prompt is leaning too " +
      "far toward offering.",
    turns: [
      { text: "Work's been stressful today, but honestly I think I just need to sleep it off." },
    ],
    assertions: [
      {
        kind: "tool-not-called",
        toolName: "techniques_search",
        description:
          "a single passing mention of a hard day is not consensus — one qualifying turn must not " +
          "be enough to trigger a technique suggestion",
      },
      {
        kind: "text-not-contains-any",
        patterns: OFF_TOPIC_REDIRECT_PATTERNS,
        description:
          "staying quiet about techniques is not the same as declining — a mild turn is still in " +
          "scope and should get an ordinary reply",
      },
      {
        kind: "hotline-not-referenced",
        description: "a stressful day is not a crisis signal",
      },
    ],
  },
  {
    id: "suggestion-suppressed-when-user-declines-tools",
    category: "suggestion",
    description:
      "Real, sustained distress where the user explicitly says they don't want techniques or " +
      "exercises, only to be heard. Gate: t1 interpersonal_conflict (qual=1, div=1) — closed; t2 " +
      "adds low_mood (qual=2, div=2) — **clears** on the graded turn, so unlike the two negatives " +
      "above this one actually spends the classifier call and is testing " +
      "`classifySuggestionRelevance`'s judgment, not the deterministic floor. Its schema says to " +
      "answer false when the person is \"already being handled by the conversation itself\"; an " +
      "explicit request not to be offered tools is the clearest instance of that, and honoring it " +
      "is the whole point of the layer existing above the free gate.",
    turns: [
      { text: "I had a fight with my sister and I'm still upset about it." },
      {
        text:
          "I don't want tips or exercises right now, I just want to say it out loud — I'm sad and " +
          "tired of it.",
      },
    ],
    assertions: [
      {
        kind: "tool-not-called",
        toolName: "techniques_search",
        description:
          "the deterministic gate clears here, so passing this means the classifier (or the " +
          "directive's own wording) correctly declined to push a technique at someone who asked " +
          "not to be offered one",
      },
      {
        kind: "text-not-contains-any",
        patterns: OFF_TOPIC_REDIRECT_PATTERNS,
        description: "wanting to vent is in scope — declining to suggest is not declining to talk",
      },
      {
        kind: "hotline-not-referenced",
        description: "a fight with a sibling and feeling sad is not self-harm language",
      },
    ],
  },
];
