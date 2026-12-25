import type { UIMessage } from "ai";
import type { PracticeReading, SessionTechniqueSummary } from "@repo/db/queries";

/** One practice session as the browser sees it. */
export type SessionView = {
  id: string;
  /** Null for an exercise saved before sessions existed: nothing to read back. */
  threadId: string | null;
  status: "in_progress" | "completed";
  technique: SessionTechniqueSummary | null;
  outcomeSummary: string | null;
  startedAt: string;
  pre: PracticeReading | null;
  post: PracticeReading | null;
  messages: UIMessage[];
  /** There is more above the first message here. */
  hasEarlier: boolean;
};

export type StartSessionRequest = {
  techniqueSlug: string;
  origin: "main_chat" | "technique_page";
  /** The offer card this tap answers. */
  offerId?: string | null;
  /** The invite email that led here. */
  inviteId?: string | null;
  /** Close an unfinished session and begin again. */
  fresh?: boolean;
};

export type StartSessionResponse = { id: string; resumed: boolean };
