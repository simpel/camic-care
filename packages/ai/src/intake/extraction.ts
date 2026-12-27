import "server-only";

// Post-session intake extraction pipeline (@repo/ai/intake/extraction).
//
// Analyzes a completed session's summary against a user's current intake notes
// to conservatively extract new background history, changing stressors, or
// updated coping mechanisms, upserting `IntakeNote` entries with automatic
// `IntakeNoteRevision` snapshots ("session_summary").

import { z } from "zod";
import { getIntakeState, saveIntakeNote } from "@repo/db/queries";
import { UsageLimitError } from "@repo/billing";
import { redactPii } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";
import { INTAKE_TOPICS, findIntakeTopic } from "../chat/intake-topics";

const ExtractionSchema = z.object({
  updates: z
    .array(
      z.object({
        topic: z
          .string()
          .describe(
            "Valid intake topic slug: presenting_problems, goals_and_aspirations, " +
              "past_treatments_and_coping, social_and_relational, lifestyle_and_daily, " +
              "or medical_and_psychiatric",
          ),
        updatedContent: z
          .string()
          .describe(
            "The updated, complete living note for this topic, incorporating new " +
              "insights from the session while retaining relevant existing context",
          ),
        reason: z
          .string()
          .describe("Brief justification of what new information triggered this update"),
      }),
    )
    .describe(
      "List of conservative updates to intake topics. ONLY include topics where " +
        "the session summary provides meaningful new background, progress, or context.",
    ),
});

const EXTRACTION_SYSTEM_PROMPT = `You are a clinical companion reviewing a completed therapy/support session summary against a user's current intake notes to update their living background record.

Rules:
- CONSERVATIVE UPDATES ONLY: Only modify a topic if the session summary contains explicit, meaningful new context, updates, or progress. If a topic wasn't mentioned or hasn't changed, DO NOT include it in the updates array.
- MEDICAL JOURNAL PARADIGM: Each updatedContent must be a clean, complete living note for that topic (a current-state summary), integrating new findings with existing valid history.
- REFER TO THE PERSON AS "they" throughout.
- NEVER invent or assume facts not present in the existing notes or session summary.
- Focus on plain language and the user's own expressions.`;

function buildExtractionCorpus(notes: readonly { topic: string; content: string }[]): string {
  if (notes.length === 0) return "(No prior intake notes exist)";
  const order = new Map(INTAKE_TOPICS.map((t, i) => [t.slug, i]));
  return [...notes]
    .sort((a, b) => (order.get(a.topic) ?? 99) - (order.get(b.topic) ?? 99))
    .map((note) => {
      const label = findIntakeTopic(note.topic)?.label ?? note.topic;
      return `Topic [${note.topic}] (${label}):\n${redactPii(note.content)}`;
    })
    .join("\n\n");
}

/**
 * Extract intake topic updates from a completed session's title & summary.
 * Reads current `IntakeNote`s, runs a single low-cost structured LLM call,
 * and saves any resulting topic updates with changeReason = "session_summary".
 */
export async function extractIntakeUpdatesFromSession(opts: {
  userId: string;
  sessionTitle: string;
  sessionSummary: string;
  defer?: Defer;
}): Promise<number> {
  try {
    const intake = await getIntakeState(opts.userId);
    const existingCorpus = buildExtractionCorpus(intake.notes);

    const prompt = [
      "Current Intake Notes:",
      existingCorpus,
      "",
      `Session Title: ${redactPii(opts.sessionTitle)}`,
      "Session Summary:",
      redactPii(opts.sessionSummary),
      "",
      "Review the session summary against the current notes. Extract conservative topic updates if the session revealed new background, progress, or context.",
    ].join("\n");

    const validSlugs = new Set(INTAKE_TOPICS.map((t) => t.slug));

    const { updates } = await runGenerateObject({
      userId: opts.userId,
      feature: "intake_extraction",
      schema: ExtractionSchema,
      system: EXTRACTION_SYSTEM_PROMPT,
      prompt,
      defer: opts.defer,
    });

    let appliedCount = 0;
    for (const update of updates) {
      if (!validSlugs.has(update.topic) || !update.updatedContent.trim()) continue;
      await saveIntakeNote(opts.userId, {
        topic: update.topic,
        content: update.updatedContent.trim(),
        source: "model",
        changeReason: "session_summary",
      });
      appliedCount += 1;
    }

    return appliedCount;
  } catch (err) {
    if (err instanceof UsageLimitError) return 0;
    console.error("[intake/extraction] failed to extract intake updates", err);
    return 0;
  }
}
