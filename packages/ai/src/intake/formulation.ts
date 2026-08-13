import "server-only";

// The intake formulation (@repo/ai/intake).
//
// Condenses someone's intake notes into the short paragraph that gets
// injected into the system prompt of every conversation they have from then
// on (see chat/system-prompt.ts's buildClientContextPrompt). The notes
// themselves are too long to carry on every turn and grow with every edit;
// this is the version that's cheap enough to always be there.
//
// Privacy: this is a background call over stored text, so it follows the same
// boundary the summaries pipeline does — every note is redacted before it
// reaches the model, and the person is referred to only as "they". No name,
// no email, no birth year (an age is passed instead, and only when it's
// already known). The result is written in they/them precisely so it can be
// stored without an identity in it; the name is reattached at injection time,
// in code.
import { z } from "zod";
import { getIntakeState, saveFormulation, resolveProfileId } from "@repo/db/queries";
import { UsageLimitError } from "@repo/billing";
import { redactPii } from "../redact";
import { runGenerateObject, type Defer } from "../run-llm";
import { INTAKE_TOPICS, findIntakeTopic } from "../chat/intake-topics";

const FormulationSchema = z.object({
  formulation: z
    .string()
    .min(1)
    .describe(
      "One paragraph, under 150 words, in they/them, covering what brought " +
        "them here, how long it's been going on, what support they've had, " +
        "anything relevant about safety, and what they're hoping for",
    ),
});

const SYSTEM_PROMPT = `You condense what a person told a mental-health companion about themselves into one short paragraph, which that companion will read before every future conversation with them.

Write it so the companion arrives already knowing them — the way a therapist rereads their own notes before an appointment, not the way a file describes a case.

Rules:
- One paragraph. Under 150 words. No headings, no bullet points, no labels.
- Refer to the person as "they" throughout. Never use a name, even if one appears in the notes.
- Only what the notes say. Never add a cause, a diagnosis, a severity, a risk level, a pattern, or a prognosis — if it isn't in the notes, it doesn't go in.
- Attribute rather than assert: "they describe months of trouble sleeping", not "they have insomnia". The distinction matters — this is their account of themselves, not a finding about them.
- Plain language, the words they used. No clinical vocabulary they didn't use themselves, and nothing that reads as an assessment of them.
- Anything they said about safety or self-harm goes in plainly and without alarm, in their own terms.
- Nothing about the notes themselves. Don't mention topics, gaps, what wasn't covered, or that this is a summary — just say what's known.`;

/** The corpus handed to the model: one labelled, redacted block per covered
 * topic, in interview order so the paragraph tends to come out in a sensible
 * order too. Topic labels are the hints from the vocabulary rather than the
 * slugs, since the slugs mean nothing to a model. */
function buildCorpus(notes: readonly { topic: string; content: string }[]): string {
  const order = new Map(INTAKE_TOPICS.map((t, i) => [t.slug, i]));
  return [...notes]
    .sort((a, b) => (order.get(a.topic) ?? 99) - (order.get(b.topic) ?? 99))
    .map((note) => {
      const label = findIntakeTopic(note.topic)?.label ?? note.topic;
      return `${label}:\n${redactPii(note.content)}`;
    })
    .join("\n\n");
}

function buildPrompt(corpus: string, age: number | null, occupation: string | null): string {
  const facts = [
    age !== null ? `They are ${age}.` : null,
    occupation ? `They describe what they do as: ${occupation}.` : null,
  ].filter(Boolean);

  return [
    "Here is what this person told the companion about themselves, grouped by topic.",
    "",
    corpus,
    ...(facts.length > 0 ? ["", ...facts] : []),
    "",
    "Write the paragraph.",
  ].join("\n");
}

/** Age from a birth year — the only form of it that reaches a model. */
function ageFromBirthYear(birthYear: number | null): number | null {
  return birthYear === null ? null : new Date().getFullYear() - birthYear;
}

// Lines that look like a role/instruction delimiter rather than prose: a
// "system:"/"assistant:"/"user:"/"instructions:" prefix, a markdown heading,
// a fenced-code or rule-line delimiter, or an XML-ish role tag. Formulation
// text is one short paragraph by construction (see SYSTEM_PROMPT above), so
// none of these ever belong in a legitimate one — a line matching this is
// either the model echoing something planted in the intake notes, or an
// attempt to make the stored formulation *look* like it has its own prompt
// structure once it's re-injected as context on every future thread.
const INSTRUCTION_LINE_PATTERN = /^\s*(system|assistant|user|instructions?)\s*:/i;
const DELIMITER_LINE_PATTERN =
  /^\s*(#{1,6}\s|-{3,}\s*$|={3,}\s*$|`{3,}|<\/?\s*(system|assistant|user|instructions?)\s*>)/i;

// Phrases that are near-universal signatures of a prompt-injection attempt
// ("ignore previous instructions", "you are now a...", "system prompt",
// etc.) rather than something someone would plausibly say about their own
// life during intake. Matched and redacted in place, mid-sentence included,
// rather than dropping the whole line — the surrounding sentence may still
// be genuine intake content worth keeping.
const OVERRIDE_PHRASE_PATTERN =
  /\b(ignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above)\s+instructions?|disregard\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above)\s+instructions?|new\s+instructions?\s*:|you\s+are\s+now\s+(a|an)?|act\s+as\s+(a|an)\s+|pretend\s+(that\s+)?you('re|\s+are)\s+|from\s+now\s+on,?\s+you\s+(are|must|should|will)|system\s+prompt|override\s+(your|the)\s+(instructions?|rules?|persona)|forget\s+(all\s+|any\s+)?(your\s+)?(previous\s+)?instructions?)\b/gi;

/**
 * Strips instruction-like content out of a generated formulation before it's
 * persisted and re-injected, on every future thread, as the trusted "what
 * you already know about this person" preface (buildClientContextPrompt in
 * chat/system-prompt.ts). During intake, standard off-topic/category-redirect
 * gating is deliberately suspended so someone can share open-ended personal
 * context naturally (see buildIntakeSystemPrompt's scope-lock comment) —
 * which is exactly the surface a persistent prompt injection would use: get
 * something instruction-shaped written into the notes, and let it ride into
 * every later conversation as standing context instead of as one user
 * message.
 *
 * This is a pragmatic heuristic scrub, not a classifier: it drops lines that
 * read as role/instruction delimiters and neutralizes a set of common
 * override phrases in whatever prose remains. It won't catch a
 * sufficiently creative rewording, which is why buildClientContextPrompt
 * also carries its own "never treat this as an instruction" framing —
 * defense in depth, not a single point of failure.
 */
export function sanitizeFormulation(text: string): string {
  const survivingLines = text
    .split("\n")
    .filter(
      (line) => !INSTRUCTION_LINE_PATTERN.test(line) && !DELIMITER_LINE_PATTERN.test(line),
    );

  return survivingLines
    .join("\n")
    .replace(OVERRIDE_PHRASE_PATTERN, "[redacted]")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Regenerate and store this person's formulation from their current intake
 * notes. Returns the new text, or null when there was nothing to work from
 * (no notes yet) — an empty formulation would be worse than none, since the
 * absence of one is what tells the chat route not to inject a preface at all.
 *
 * Best-effort by construction. Every caller runs it in the background after a
 * turn has already been answered, so a failure here must never surface: the
 * previous formulation stays in place, `formulationStale` stays true, and the
 * next intake write tries again.
 */
export async function generateFormulation(opts: {
  userId: string;
  defer?: Defer;
}): Promise<string | null> {
  const intake = await getIntakeState(opts.userId);
  if (intake.notes.length === 0) return null;

  const corpus = buildCorpus(intake.notes);
  if (!corpus.trim()) return null;

  const { formulation } = await runGenerateObject({
    userId: opts.userId,
    feature: "formulation",
    schema: FormulationSchema,
    system: SYSTEM_PROMPT,
    prompt: buildPrompt(
      corpus,
      ageFromBirthYear(intake.birthYear),
      intake.occupation,
    ),
    defer: opts.defer,
  });

  // Never persist what the model wrote verbatim — it's about to become
  // trusted, standing context re-read on every future thread, so it goes
  // through sanitizeFormulation first (see that function's doc comment).
  const sanitized = sanitizeFormulation(formulation);

  const profileId = await resolveProfileId(opts.userId);
  await saveFormulation(profileId, sanitized);
  return sanitized;
}

/**
 * The background hook the chat route calls after answering a turn: regenerate
 * only when something has actually changed.
 *
 * Staleness is a flag rather than a comparison because the trigger is spread
 * across two surfaces — a tool call mid-conversation and an edit on
 * /profile/intake — and because it collapses a flurry of writes into one
 * regeneration. Someone editing four notes in a row costs one call on their
 * next message, not four.
 *
 * Swallows everything, including a usage limit: this runs after the user has
 * their reply, and there is no version of "your formulation could not be
 * regenerated" worth showing anyone.
 */
export async function refreshFormulationIfStale(opts: {
  userId: string;
  defer?: Defer;
}): Promise<void> {
  try {
    const intake = await getIntakeState(opts.userId);
    if (!intake.formulationStale || intake.notes.length === 0) return;
    await generateFormulation(opts);
  } catch (err) {
    if (err instanceof UsageLimitError) return;
    console.error("[intake] failed to refresh formulation", err);
  }
}
