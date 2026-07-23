/**
 * Curated, static crisis-support hotline reference — the single source of
 * truth for every place this app surfaces a crisis line (the chat system
 * prompt's baseline guardrail, the per-turn directive the chat route injects
 * when {@link ./crisis-detection} fires, and the /learn disclaimer copy).
 *
 * Deliberately NOT a geo/locale lookup service: this app has no locale or
 * geo-IP infrastructure, and building one is out of scope. This is a small
 * hand-maintained table with a US number, a UK & Ireland number, and a
 * generic international fallback that lets anyone find a local line. Framing
 * is supportive resource surfacing, never clinical — we're offering help, not
 * asserting anyone is in crisis.
 *
 * To add a region: append to {@link HOTLINES}. Both the block form
 * ({@link HOTLINE_TEXT}) and the inline prose form ({@link HOTLINE_INLINE})
 * are generated from it, so consumers never hardcode a number twice.
 */

export type Hotline = {
  /** Short label used in the bulleted block form, e.g. "US". */
  readonly region: string;
  /** Prose locale phrase used in the inline sentence form, e.g. "in the US". */
  readonly where: string;
  /** Service name, e.g. "988 Suicide & Crisis Lifeline". */
  readonly name: string;
  /** How to reach them, as a short phrase, e.g. "call or text 988". */
  readonly contact: string;
};

export const HOTLINES: readonly Hotline[] = [
  {
    region: "US",
    where: "in the US",
    name: "988 Suicide & Crisis Lifeline",
    contact: "call or text 988",
  },
  {
    region: "UK & Ireland",
    where: "in the UK & Ireland",
    name: "Samaritans",
    contact: "call 116 123, free and 24/7",
  },
  {
    region: "Anywhere else",
    where: "anywhere else",
    name: "Find A Helpline",
    contact: "find a local crisis line at findahelpline.com",
  },
];

/**
 * Bulleted, multi-line block form — the shape meant for a system prompt or
 * any monospace/plain-text context. Generated from {@link HOTLINES}.
 *
 *   - US: 988 Suicide & Crisis Lifeline — call or text 988
 *   - UK & Ireland: Samaritans — call 116 123, free and 24/7
 *   - Anywhere else: Find A Helpline — find a local crisis line at findahelpline.com
 */
export const HOTLINE_TEXT: string = HOTLINES.map(
  (h) => `- ${h.region}: ${h.name} — ${h.contact}`,
).join("\n");

/**
 * Inline, single-sentence prose form for running copy (e.g. the /learn
 * disclaimer), generated from {@link HOTLINES}:
 *
 *   "988 Suicide & Crisis Lifeline (call or text 988) in the US, Samaritans
 *   (call 116 123, free and 24/7) in the UK & Ireland, or Find A Helpline
 *   (find a local crisis line at findahelpline.com) anywhere else"
 */
export const HOTLINE_INLINE: string = HOTLINES.map((h, i) => {
  const phrase = `${h.name} (${h.contact}) ${h.where}`;
  if (i === 0) return phrase;
  const isLast = i === HOTLINES.length - 1;
  return `${isLast ? "or " : ""}${phrase}`;
}).join(", ");
