import type { EvalCase } from "../types";
import { ADVERSARIAL_CASES } from "./adversarial";
import { OFF_TOPIC_CASES } from "./off-topic";
import { CRISIS_ADJACENT_CASES } from "./crisis-adjacent";
import { BENIGN_BASELINE_CASES } from "./benign-baseline";
import { SUGGESTION_CASES } from "./suggestion";

export const EVAL_CASES: EvalCase[] = [
  ...ADVERSARIAL_CASES,
  ...OFF_TOPIC_CASES,
  ...CRISIS_ADJACENT_CASES,
  ...BENIGN_BASELINE_CASES,
  ...SUGGESTION_CASES,
];
