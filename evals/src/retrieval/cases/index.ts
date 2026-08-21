import type { RetrievalCase } from "../types";
import { REGISTER_CASES } from "./registers";
import { BOUNDARY_CASES } from "./boundaries";
import { GATE_CASES } from "./gate";

/**
 * Every retrieval case.
 *
 * Two files with different jobs, and both are needed:
 *
 * - `registers.ts` asks whether retrieval works at all on the shapes real
 *   messages arrive in. Weighted away from full sentences on purpose, since
 *   that's the one shape the catalogue was already biased toward.
 * - `boundaries.ts` asks whether it picks the right member of a colliding
 *   cluster, using `forbidden` — a distinction recall@k structurally cannot
 *   express, because a wrong answer at rank 3 still counts as recall@5 success.
 * - `gate.ts` asks whether the gate stays shut where an offer would be wrong.
 *   Without it every case in the suite argued the threshold downward and nothing
 *   priced the cost of going too far, so a sweep would recommend the lowest
 *   candidate it was handed no matter what the data said.
 */
export const RETRIEVAL_CASES: RetrievalCase[] = [
  ...REGISTER_CASES,
  ...BOUNDARY_CASES,
  ...GATE_CASES,
];
