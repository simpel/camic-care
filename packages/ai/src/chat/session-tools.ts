import "server-only";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { completePracticeSession } from "@repo/db/queries";
import { MAX_DISTRESS, MIN_DISTRESS } from "@repo/db/constants";

/** A wrap-up is a couple of sentences, not a report. */
export const MAX_OUTCOME_SUMMARY_LENGTH = 400;

/** Tools that end the turn: each puts something on screen that the person has
 * to answer, so a model that kept writing would be talking over it. */
export const SESSION_TURN_ENDING_TOOLS = [
  "present_choices",
  "distress_rating",
  "exercise_present",
  "session_complete",
] as const;

/**
 * What the assistant can do inside a practice session. Deliberately five
 * things and no data access: a session works through one technique, and the
 * person's history stays in the main chat.
 *
 * `distress_rating` and `exercise_present` only draw something. The reading
 * and the finished exercise are saved by the tap itself (`/api/practice-ratings`,
 * `/api/exercises`), so neither depends on the model remembering to.
 */
export function buildSessionTools({
  userId,
  sessionId,
  exerciseSlugs,
}: {
  userId: string;
  sessionId: string;
  exerciseSlugs: readonly string[];
}): ToolSet {
  const [firstExercise, ...otherExercises] = exerciseSlugs;

  return {
    present_choices: tool({
      description:
        "Show 2-4 short answers as buttons under your message, when a step has obvious ones. Each is something the person could say. At most once per reply, last. They can type instead, so never include an opt-out.",
      inputSchema: z.object({
        options: z.array(z.string().min(1).max(120)).min(2).max(4),
      }),
      execute: async ({ options }) => ({ question: null, options, optional: true }),
    }),

    distress_rating: tool({
      description:
        "Show the 0-10 scale for the closing reading, once, when the practice is over. The opening one has already been asked.",
      inputSchema: z.object({
        question: z
          .string()
          .min(1)
          .max(120)
          .describe("The question above the buttons, in your own voice"),
      }),
      execute: async ({ question }) => ({
        phase: "post" as const,
        question,
        min: MIN_DISTRESS,
        max: MAX_DISTRESS,
      }),
    }),

    ...(firstExercise
      ? {
          exercise_present: tool({
            description:
              "Put one of this technique's interactive exercises on screen. Say in one sentence what it is for first.",
            inputSchema: z.object({
              exerciseSlug: z.enum([firstExercise, ...otherExercises]),
              instructions: z
                .string()
                .max(300)
                .optional()
                .describe("One sentence of guidance shown with it, about their situation"),
            }),
            execute: async ({ exerciseSlug, instructions }) => ({
              exerciseSlug,
              instructions: instructions ?? null,
            }),
          }),
        }
      : {}),

    session_complete: tool({
      description:
        "Close this session. Call it once the closing reading has been answered or declined, or if they've already left it behind.",
      inputSchema: z.object({
        outcomeSummary: z
          .string()
          .min(1)
          .max(MAX_OUTCOME_SUMMARY_LENGTH)
          .describe(
            "Two or three plain sentences to them, in the second person: what they worked on and what came of it. Only what happened here",
          ),
      }),
      execute: async ({ outcomeSummary }) => {
        try {
          const session = await completePracticeSession(userId, sessionId, outcomeSummary);
          if (!session) return { error: "This session no longer exists." };
          return {
            completed: true as const,
            techniqueName: session.technique?.name ?? null,
            outcomeSummary: session.outcomeSummary,
          };
        } catch (err) {
          console.error("[session] failed to complete", err);
          return { error: "Could not close the session just now." };
        }
      },
    }),
  };
}
