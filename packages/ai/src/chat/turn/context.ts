import type { StopCondition, ToolSet, UIMessage } from "ai";
import type { PracticeSessionDetail } from "@repo/db/queries";
import type { Defer } from "../../run-llm";
import type { OfferCardPayload } from "./decide-stage";

export type StoredMessage = { id: string; role: string; parts: unknown; createdAt: Date };

/** What both kinds of turn know by the time they plan their model call. */
export type TurnContext = {
  userId: string;
  profileId: string;
  threadId: string;
  turnId: string;
  message: UIMessage;
  /** The user's text, or "" on a turn that isn't theirs. */
  text: string;
  /** Newest page of the thread before this turn, oldest first. */
  history: StoredMessage[];
  crisis: boolean;
  defer: Defer;
};

export type MainTurnContext = TurnContext & {
  /** This message begins a new topic by its nature: the first ever, or the
   * reply to a visit's opening. */
  startsTopic: boolean;
};

export type SessionTurnContext = TurnContext & { session: PracticeSessionDetail };

/**
 * How one turn differs from another. Everything else about running it (credits,
 * history budget, crisis backstop, persistence) is the same in both chats and
 * lives in `execute.ts`.
 */
export type TurnPlan = {
  /** Who the assistant is here and what it knows, most general first. */
  background: string[];
  /** Instructions for this turn alone. They go last, closest to the reply. */
  directives: string[];
  tools: ToolSet;
  /** Extra reasons to stop, beyond the step and time ceilings. */
  stopWhen: StopCondition<ToolSet>[];
  offerCard: OfferCardPayload | null;
  topicShiftVerdict: TopicShiftVerdict;
};

/**
 * Where the topic-shift classifier leaves its answer. It runs beside the
 * stream, not before it, because the only thing waiting for it is a question
 * shown after the reply has finished. Still false if it failed or was slow.
 */
export type TopicShiftVerdict = { proposed: boolean };
