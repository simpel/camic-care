import type { RetrievalCase } from "../types";
import { REGISTER_CASES } from "./registers";
import { BOUNDARY_CASES } from "./boundaries";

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
 */
export const RETRIEVAL_CASES: RetrievalCase[] = [...REGISTER_CASES, ...BOUNDARY_CASES];
