// Crisis/safety backstop for the in-app chat (@repo/ai/safety). Pure,
// Prisma-free modules: a static hotline reference table, a deterministic
// keyword detector, and the per-turn system directive injected on detection.
// Safe to import from both server routes and (server-rendered) UI copy.
export {
  HOTLINES,
  HOTLINE_TEXT,
  HOTLINE_INLINE,
  type Hotline,
} from "./hotlines";
export { detectCrisisSignal, detectCrisisSignalAcrossRecentTurns } from "./crisis-detection";
export { CRISIS_SYSTEM_DIRECTIVE } from "./directive";
export { PERSONA_GROUND_RULES } from "./persona";
