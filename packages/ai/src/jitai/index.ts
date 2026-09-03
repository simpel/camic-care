/**
 * The decision layer, whole.
 *
 * Everything pure comes through `./policy`, which is also a subpath export of
 * its own — see its header for why the split exists. What this barrel adds is
 * the two modules that cannot be pure: `decide.ts`, which reads the catalogue
 * and the history, and `veto.ts`, which spends a credit. Both start with
 * `import "server-only"`, which makes this barrel server-only by
 * construction.
 */

export * from "./policy";

export { checkAppropriateness } from "./veto";
export type { CheckAppropriatenessInput, VetoDecision } from "./veto";

export { decideIntervention } from "./decide";
export type { DecideInterventionInput, DecisionOutcome } from "./decide";
