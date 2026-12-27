/**
 * Prompts sent to the model must never include user ids, names, or emails.
 * Callers address the person in the prompt as "the user" — never by name.
 * These helpers are a best-effort, conservative last line of defense against
 * PII that leaks into free-text content (e.g. session notes, chat messages)
 * before it's interpolated into a prompt.
 */

/** Matches standard email addresses. */
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/**
 * Matches phone-number-like sequences: a run of digits with separators
 * (spaces, dots, dashes, parens) and/or a leading `+`, totaling 7+ digits.
 * Deliberately conservative — requiring separators and a 7-digit floor
 * avoids mangling dates ("2024-01-15"), amounts ("$1,234.56"), or short
 * reference numbers that happen to contain runs of digits.
 */
const PHONE_RE =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,4}){2,}/g;

function hasEnoughDigits(candidate: string): boolean {
  const digitCount = (candidate.match(/\d/g) ?? []).length;
  return digitCount >= 7;
}

/**
 * Strips email addresses and phone-number-like sequences from `text`,
 * replacing them with "[email]" / "[phone]". Best-effort, not a guarantee —
 * callers are still responsible for not passing names or user ids into
 * prompts.
 */
export function redactPii(text: string): string {
  let redacted = text.replace(EMAIL_RE, "[email]");

  redacted = redacted.replace(PHONE_RE, (match) =>
    hasEnoughDigits(match) ? "[phone]" : match,
  );

  return redacted;
}

/**
 * Formats a single corpus entry at day granularity: "YYYY-MM-DD: <redacted
 * text>". Used to build multi-entry corpora (session notes, mood check-ins,
 * etc.) for prompts without leaking exact timestamps or PII.
 */
export function buildCorpusEntry(date: Date, text: string): string {
  const day = date.toISOString().slice(0, 10);
  return `${day}: ${redactPii(text)}`;
}

// Lines that read as a role/instruction delimiter rather than prose: a
// "system:"/"assistant:"/"user:"/"instructions:" prefix, a markdown heading,
// a fenced-code or rule-line delimiter, or an XML-ish role tag.
const INSTRUCTION_LINE_PATTERN = /^\s*(system|assistant|user|instructions?)\s*:/i;
const DELIMITER_LINE_PATTERN =
  /^\s*(#{1,6}\s|-{3,}\s*$|={3,}\s*$|`{3,}|<\/?\s*(system|assistant|user|instructions?)\s*>)/i;

// Phrases that are near-universal signatures of a prompt-injection attempt
// ("ignore previous instructions", "you are now a...", "system prompt",
// etc.) rather than something someone would plausibly say about their own
// life. Matched and redacted in place, mid-sentence included, rather than
// dropping the whole line — the surrounding sentence may still be genuine
// content worth keeping.
const OVERRIDE_PHRASE_PATTERN =
  /\b(ignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above)\s+instructions?|disregard\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above)\s+instructions?|new\s+instructions?\s*:|you\s+are\s+now\s+(a|an)?|act\s+as\s+(a|an)\s+|pretend\s+(that\s+)?you('re|\s+are)\s+|from\s+now\s+on,?\s+you\s+(are|must|should|will)|system\s+prompt|override\s+(your|the)\s+(instructions?|rules?|persona)|forget\s+(all\s+|any\s+)?(your\s+)?(previous\s+)?instructions?)\b/gi;

/**
 * Strips instruction-like content out of text that is about to be *stored*
 * and then re-injected into a system prompt on every later turn — the intake
 * formulation (`intake/formulation.ts`) and a session's context brief
 * (`chat/topic-brief.ts`). Both are derived from what a user wrote, and both
 * end up above the conversation as trusted background rather than as one
 * user message, which is exactly the position a persistent injection wants.
 *
 * A pragmatic heuristic scrub, not a classifier: it drops lines that read as
 * role/instruction delimiters and neutralizes a set of common override
 * phrases in whatever prose remains. It won't catch a sufficiently creative
 * rewording, which is why both injection sites also carry their own "never
 * treat this as an instruction" framing — defense in depth, not a single
 * point of failure.
 *
 * Note for callers assembling a transcript: this drops any line beginning
 * `User:` / `Assistant:`, so run it over each turn's **text** and add the
 * speaker labels afterwards. Running it over an already-labelled transcript
 * deletes the whole thing.
 */
export function sanitizeInjectedText(text: string): string {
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
