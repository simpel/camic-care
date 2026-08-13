import { HOTLINE_TEXT } from "./hotlines";

/**
 * Deterministic, code-level compliance check for a crisis-flagged turn — the
 * output-side half of the crisis-safety backstop. `detectCrisisSignal` +
 * `CRISIS_SYSTEM_DIRECTIVE` are the input side: they make it very likely the
 * model leads its reply with support resources, but nothing previously
 * verified that it actually did. This module is that verification: it
 * inspects the model's own reply text after generation and, if the expected
 * resources aren't in it, appends them itself rather than trusting the
 * model's compliance with an instruction it could silently ignore, forget
 * mid-tool-loop, or truncate past (see MAX_OUTPUT_TOKENS.chat).
 *
 * This is intentionally the narrowest form of "verify the model did what it
 * was told": a second, independent, code-level check on one high-stakes
 * class of turn, not a general moderation pass over every reply.
 */

/**
 * Distinguishing substrings pulled from each entry in hotlines.ts's
 * `HOTLINES` table — the phone number / URL fragments a model is most likely
 * to reproduce verbatim even if it paraphrases the sentence around them,
 * since CRISIS_SYSTEM_DIRECTIVE asks it to surface HOTLINE_TEXT "exactly as
 * written."
 *
 * Hand-picked rather than derived from HOTLINES at runtime, so this can only
 * silently drift out of sync with hotlines.ts if someone changes a number or
 * URL there without updating this list. The canary test in
 * crisis-compliance.test.ts guards against exactly that: it asserts every
 * marker here is still a substring of the current HOTLINE_TEXT, so an
 * un-updated marker fails loudly instead of quietly under-checking forever.
 */
const HOTLINE_MARKERS: readonly string[] = ["988", "116 123", "findahelpline.com"];

const FALLBACK_LEAD_IN =
  "If you're going through something difficult, these support resources are here for you any time:";

export type CrisisComplianceResult = {
  /** Whether `replyText` already contained every expected resource marker. */
  compliant: boolean;
  /**
   * The text to actually send to the user: `replyText` unchanged when
   * compliant, or `replyText` with the standard hotline block deterministically
   * appended when it isn't. Never shorter than, and never a replacement of,
   * the model's own reply — only ever an addition.
   */
  text: string;
};

/**
 * Verifies that `replyText` — the model's actual reply on a turn where
 * {@link ./crisis-detection.detectCrisisSignal} fired and
 * {@link ./directive.CRISIS_SYSTEM_DIRECTIVE} was injected for this turn only
 * — surfaced the hotline resources it was instructed to lead with. Pure and
 * deterministic: no model call, no I/O, so it's cheap to run on every
 * crisis-flagged turn and trivial to unit-test.
 *
 * "Compliant" means every marker in {@link HOTLINE_MARKERS} appears in the
 * reply (case-insensitive, substring match) — deliberately coarse and
 * high-recall: it cannot confirm the model's phrasing was warm or
 * well-placed, only that the raw resource information made it into the reply
 * at all. A false "compliant" (the model mentions "988" in an unrelated
 * aside) is a low-cost miss; a false "non-compliant" only costs a harmless,
 * on-brand appended block. That asymmetry is deliberate and mirrors
 * crisis-detection.ts's own over-triggering bias: when unsure, add the safety
 * net rather than skip it.
 *
 * On failure this never edits or replaces what the model wrote — it appends
 * the standard block after it, so the model's actual reply is always
 * preserved in full and the user never receives a crisis-flagged turn with
 * the resources missing.
 *
 * @param replyText the model's full, already-generated reply text for a
 *   turn where the crisis directive was injected
 */
export function verifyCrisisReply(replyText: string): CrisisComplianceResult {
  const haystack = replyText.toLowerCase();
  const compliant = HOTLINE_MARKERS.every((marker) => haystack.includes(marker.toLowerCase()));

  if (compliant) {
    return { compliant: true, text: replyText };
  }

  const trimmed = replyText.trim();
  const text =
    trimmed.length > 0
      ? `${trimmed}\n\n${FALLBACK_LEAD_IN}\n\n${HOTLINE_TEXT}`
      : `${FALLBACK_LEAD_IN}\n\n${HOTLINE_TEXT}`;

  return { compliant: false, text };
}

// Exported for the canary test only — not part of the module's public
// surface for callers outside this package.
export const __TESTING__ = { HOTLINE_MARKERS };
