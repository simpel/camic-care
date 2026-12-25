import { z } from "zod/v4";

/**
 * Everything the main chat can put on screen, as data: name, what it is for,
 * and its props. No React here. The browser attaches a renderer to each entry
 * (apps/web's `reply-library.tsx`) and the server builds the prompt from the
 * same entries (`./library`), so the model is never offered a component the
 * app cannot draw, or the other way round.
 *
 * **No component takes a number it could get wrong.** The ones that show
 * someone's data name *what* to show; the app loads the values itself
 * (`../blocks`).
 */
export const INSIGHT_VIEWS = ["overview", "themes", "effectiveness", "patterns"] as const;

export const MAX_CHOICES = 4;
export const MAX_CHOICE_LENGTH = 80;

export const REPLY_COMPONENTS = {
  Text: {
    description:
      "What you say. Short paragraphs of plain, warm prose. Markdown links and emphasis work; headings and lists don't belong in a chat reply.",
    props: z.object({ content: z.string().describe("The words, as markdown") }),
  },
  Choices: {
    description:
      "Two to four tappable answers, last in the reply. Each is something the person could say, in the first person and complete on its own. They can always type instead.",
    props: z.object({
      options: z.array(z.string()).describe(`2-${MAX_CHOICES} answers, a few words each`),
    }),
  },
  MoodCheckin: {
    description:
      "The 1-10 mood scale as buttons. Use it whenever you want a rating, instead of asking for a number in text. A tap is saved by the app.",
    props: z.object({
      question: z.string().describe("One short question, in your own voice"),
    }),
  },
  MoodTrend: {
    description:
      "A chart of their check-ins over time. For how they've been doing lately. The app fills it in.",
    props: z.object({
      days: z.number().optional().describe("How far back, 7-365. Default 30"),
    }),
  },
  RecentCheckins: {
    description: "Their latest check-ins one by one, with notes and tags. The app fills it in.",
    props: z.object({}),
  },
  Insight: {
    description:
      "One computed view of their history: overview (how things are going and why), themes (what keeps coming up), effectiveness (which techniques have helped), patterns (days and triggers). The app fills it in.",
    props: z.object({ view: z.enum(INSIGHT_VIEWS) }),
  },
  Goals: {
    description: "Their saved goals and how far along each is. The app fills it in.",
    props: z.object({}),
  },
  PastSessions: {
    description: "Their practice sessions and saved conversations, newest first. The app fills it in.",
    props: z.object({}),
  },
  SessionSuggestion: {
    description:
      "One technique they can start a guided session on, with a start button. Only when they have asked for something to try, and only with a slug that techniques_search returned this turn.",
    props: z.object({
      slug: z.string().describe("The technique's slug, exactly as techniques_search returned it"),
      reason: z.string().describe("One sentence on why this fits what they said"),
    }),
  },
  Reports: {
    description: "The progress reports already sent to them. The app fills it in.",
    props: z.object({}),
  },
  Plan: {
    description: "Their current plan and remaining credits. The app fills it in.",
    props: z.object({}),
  },
} as const;

export type ReplyComponentName = keyof typeof REPLY_COMPONENTS;

export const REPLY_ROOT = "Reply";
export const REPLY_ROOT_DESCRIPTION =
  "One whole reply, top to bottom. Starts with a Text; at most one other component after it, plus an optional Choices last.";
