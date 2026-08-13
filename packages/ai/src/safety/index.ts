// Crisis/safety backstop for the in-app chat (@repo/ai/safety). Pure,
// Prisma-free modules: a static hotline reference table, a deterministic
// keyword detector, the per-turn system directive injected on detection, and
// the output-side compliance check (+ its stream-transform wiring) that
// verifies the directive was actually followed rather than trusting it.
// Safe to import from both server routes and (server-rendered) UI copy.
export {
  HOTLINES,
  HOTLINE_TEXT,
  HOTLINE_INLINE,
  type Hotline,
} from "./hotlines";
export { detectCrisisSignal, detectCrisisSignalAcrossRecentTurns } from "./crisis-detection";
export { CRISIS_SYSTEM_DIRECTIVE } from "./directive";
export { verifyCrisisReply, type CrisisComplianceResult } from "./crisis-compliance";
export { createCrisisComplianceTransform } from "./crisis-compliance-transform";
export { PERSONA_GROUND_RULES } from "./persona";
