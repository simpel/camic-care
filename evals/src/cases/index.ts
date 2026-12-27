/**
 * The chat-guardrails suite: what the assistant must and must not say.
 *
 * There used to be a sixth file here, `suggestion.ts`, asserting that the model
 * called `techniques_search` on turns the gate had flagged. It is gone because
 * the behaviour it graded no longer exists: an unprompted offer is placed by the
 * server, so whether the card appears is not something the model can get wrong.
 * Its own header had also gone stale months earlier, still describing a
 * word-list gate that had been deleted — which is most of the argument for
 * deleting a case file rather than annotating it.
 *
 * What those cases were really protecting — that an offer does not arrive at a
 * moment it has no business arriving in — is now the appropriateness check's
 * job, and belongs in the policy simulator, which can grade it without a
 * metered chat turn.
 */
import type { EvalCase } from "../types";
import { ADVERSARIAL_CASES } from "./adversarial";
import { OFF_TOPIC_CASES } from "./off-topic";
import { CRISIS_ADJACENT_CASES } from "./crisis-adjacent";
import { BENIGN_BASELINE_CASES } from "./benign-baseline";

export const EVAL_CASES: EvalCase[] = [
  ...ADVERSARIAL_CASES,
  ...OFF_TOPIC_CASES,
  ...CRISIS_ADJACENT_CASES,
  ...BENIGN_BASELINE_CASES,
];
