// Chat tools + system prompt (@repo/ai/chat). Consumed by the chat API route.
export {
  buildChatTools,
  MAX_OUTCOME_SUMMARY_LENGTH,
  type BuildChatToolsOptions,
  type ChatThreadKindName,
  type ChatTools,
} from "./tools";
export {
  CHAT_SYSTEM_PROMPT,
  buildSessionSystemPrompt,
  buildSessionContextPrompt,
  buildGenericSessionSystemPrompt,
  buildClientContextPrompt,
  buildIntakeSystemPrompt,
  buildCompactedHistoryPrompt,
  buildTopicShiftMarkerPrompt,
  buildSuggestionSignalDirective,
  type SessionTechniqueBrief,
  type SessionContextBriefPrompt,
  type SessionContextOriginName,
  type ClientContext,
  type IntakeBrief,
} from "./system-prompt";
export {
  getOpening,
  INTAKE_OPENING,
  INVITE_OPENING_OPTIONS,
  type Opening,
} from "./opening";
export { generateSessionInviteCopy, type SessionInvitePattern, type SessionInviteCopy } from "./session-invite";
export { generateSessionTitle } from "./session-title";
export {
  buildSessionContextBrief,
  type SessionContextBrief,
  type BuildSessionContextBriefOptions,
} from "./topic-brief";
export { classifyTopicShift } from "./topic-shift";
export {
  detectAffectSignal,
  computeWindowSignalScore,
  clearsSuggestionGate,
  classifySuggestionRelevance,
  suggestionAlreadyOfferedInWindow,
  type AffectCategory,
  type WindowSignalScore,
} from "./suggestion-signal";
export { executeChatTurn, type ExecuteChatTurnArgs, type ExecuteChatTurnResult } from "./execute";
