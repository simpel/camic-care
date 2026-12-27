import "server-only";
import { z } from "zod";
import { buildTranscript, type TranscriptMessage } from "../summaries";
import { logFailOpenLlmError, runGenerateObject, type Defer } from "../run-llm";

/**
 * The appropriateness check: the one paid call in the decision layer.
 *
 * ## What changed about the question
 *
 * The classifier this replaces was asked, once the gate cleared, whether "a
 * technique or a practice session would help" — an abstract judgement about a
 * window of conversation, made before anything had been chosen. It declined 22
 * of 23 calls in production, and the reason is visible in the question: the
 * thing being asked was itself an ordinary supportive conversation, so "are
 * they already being helped" was always true. Rewriting the prompt to lean the
 * other way papered over it.
 *
 * This asks something else. The policy has already drawn a specific arm, so the
 * question is whether offering *this technique, now* would be wrong. That is
 * concrete, checkable, and answerable without any theory of whether the
 * conversation is going well: someone mid-sentence about their sister's panic
 * attacks is not being offered a breathing exercise for themselves, and that is
 * visible in four turns of transcript.
 *
 * ## Why it runs after the draw
 *
 * Cost. `MIN_CHARGE_MILLICREDITS` bills a whole credit per call regardless of
 * size, so a per-turn classifier would spend a free-tier account in twenty
 * turns. Running after the draw means it is paid for only on turns where
 * something is actually about to be offered — and because any decision that
 * reaches this check consumes one of the day's offer slots, vetoed or not, paid
 * calls per person per day are bounded by `maxOffersPerDay` rather than by
 * traffic. The predecessor had no such bound.
 *
 * ## Which way it fails
 *
 * By tier. A `freely` technique fails **open** — the tier means it is safe to
 * surface unprompted, so a provider timeout should cost a missed check rather
 * than a missed moment. Anything above that fails **closed**: the whole reason
 * a higher tier exists is that surfacing it needs judgement, and an unavailable
 * judgement is not a judgement. One deadline, no retries — see `run-llm.ts` on
 * why a short budget *is* the retry policy.
 */

/** Wall-clock ceiling. Runs inline on a user's turn, so a slow provider must
 * cost an offer, never the reply. */
const VETO_TIMEOUT_MS = 4_000;

/** How much conversation the check sees. Four turns is what makes the
 * concrete question answerable — who is this about, did they just say they
 * would rather talk — and no more, because the abstract question this replaces
 * is exactly what a longer window invites. */
const VETO_CONTEXT_MESSAGES = 4;

const VetoSchema = z.object({
  block: z
    .boolean()
    .describe(
      "True only when offering this specific technique right now would be wrong. False otherwise.",
    ),
  reason: z
    .string()
    .max(80)
    .optional()
    .describe("A few words naming what makes it wrong. Omit when not blocking."),
});

/**
 * Deliberately narrow, and written to be *answerable*.
 *
 * It does not ask whether an offer would help — that is the policy's job, and
 * asking a model to second-guess it reintroduces the judgement that failed. It
 * asks for the specific, visible reasons an otherwise-reasonable offer is wrong
 * in this moment, and says that anything else is a false.
 *
 * The enumerated cases are the ones a policy over a state vector genuinely
 * cannot see, because they are about *reference* and *stated preference* rather
 * than about affect: who the distress belongs to, and whether they have already
 * said no.
 */
const SYSTEM_PROMPT = [
  "You are a final check in a self-guided therapy app. A technique has already been chosen to " +
    "offer someone as a card under the reply they are getting anyway. Your only job is to catch " +
    "the cases where putting that card there would be wrong.",
  "Block it when, and only when, one of these is visible in the conversation:",
  "- The distress being described is someone else's, not theirs — they are worried about a " +
    "friend, or describing what happened to a relative. A coping technique aimed at them answers " +
    "a question nobody asked.",
  "- They have already said they would rather just talk, or have turned down help on this topic.",
  "- They are mid-way through telling you something and stopping to hand them an exercise would " +
    "read as not listening.",
  "- The technique is plainly aimed at something other than what they are dealing with.",
  "Otherwise do not block. You are not being asked whether the offer will help, whether the " +
    "moment is ideal, or whether the conversation is going well — those are decided elsewhere, " +
    "and second-guessing them here is not what this check is for. An unwanted card costs someone " +
    "a glance; blocking a wanted one costs them the moment.",
].join("\n\n");

function buildPrompt(technique: string, transcript: string): string {
  return [
    "Recent conversation:",
    transcript,
    "",
    `About to offer: ${technique}`,
    "",
    "Would putting that card there right now be wrong?",
  ].join("\n");
}

export type VetoDecision = {
  block: boolean;
  reason: string | null;
};

export type CheckAppropriatenessInput = {
  userId: string;
  profileId?: string;
  turnId?: string;
  /** The technique's name, or null for a general practice session. Names only —
   * never the clinical prompt, which is for running the exercise, not for
   * judging whether to offer it. */
  techniqueName: string | null;
  /** Whether a failure should allow the offer through. Derived from the arm's
   * tier by the caller, so this module holds no opinion about tiers. */
  failOpen: boolean;
  windowMessages: TranscriptMessage[];
  defer?: Defer;
};

/**
 * Runs the check. Never throws: it returns a decision either way, because the
 * caller has already drawn an arm and needs an answer, and the fail direction
 * is a property of that arm rather than of the error.
 */
export async function checkAppropriateness(
  input: CheckAppropriatenessInput,
): Promise<VetoDecision> {
  const transcript = buildTranscript(input.windowMessages.slice(-VETO_CONTEXT_MESSAGES));
  // Nothing to read means nothing to object to — and on a thread's first turn
  // there is genuinely no evidence either way.
  if (!transcript) return { block: false, reason: null };

  const subject = input.techniqueName ?? "a general practice session";

  try {
    const { block, reason } = await runGenerateObject({
      userId: input.userId,
      profileId: input.profileId,
      turnId: input.turnId,
      feature: "intervention_veto",
      schema: VetoSchema,
      system: SYSTEM_PROMPT,
      prompt: buildPrompt(subject, transcript),
      defer: input.defer,
      timeoutMs: VETO_TIMEOUT_MS,
    });
    return { block, reason: block ? (reason ?? "unspecified") : null };
  } catch (err) {
    // A hit deadline is a routine outcome here, and passing the DOMException an
    // abort throws to `console.error` prints the class's whole numeric constant
    // table — which is how a working fail-open path once filled the production
    // log like an incident. `logFailOpenLlmError` is the one line.
    logFailOpenLlmError("[jitai] appropriateness check failed", err);
    return input.failOpen
      ? { block: false, reason: null }
      : { block: true, reason: "check unavailable" };
  }
}
