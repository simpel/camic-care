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
