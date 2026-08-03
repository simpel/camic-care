/**
 * The intake interview's topic vocabulary — the things a first conversation
 * tries to come away knowing, in the order it would naturally reach for them.
 *
 * This module deliberately imports nothing. It's exported on its own subpath
 * (`@repo/ai/chat/intake-topics`) for the same reason `insights/kinds` is:
 * `/profile/intake`'s client component needs these labels, and value-importing
 * the `./chat` barrel would drag Prisma — and therefore `pg` — into the browser
 * bundle and break the production build.
 *
 * The slugs are the contract with `IntakeNote.topic` (a plain String column,
 * not a DB enum, so adding a topic here never needs a migration). Changing an
 * existing slug orphans every note stored under the old one — add a new topic
 * instead, or write a backfill.
 */

export type IntakeTopic = {
  /** Stored in `IntakeNote.topic`; also what the model passes to
   * `intake_note_save`. */
  slug: string;
  /** Shown as the field heading on /profile/intake. Written as the person's
   * own words about themselves, not as a clinical category — this is a page
   * they read about themselves, so "Your history with this" rather than
   * "Presenting history". */
  label: string;
  /** The one-line description of what belongs here, shared by the intake
   * prompt (so the model knows what it's collecting) and the page (so a
   * person editing it knows what to write). Second person for the UI; the
   * prompt builder reframes it. */
  hint: string;
  /** Required topics gate `intake_complete`. The optional ones are genuinely
   * optional: worth asking, never worth blocking the first conversation on. */
  required: boolean;
};

export const INTAKE_TOPICS: readonly IntakeTopic[] = [
  {
    slug: "presenting",
    label: "What brought you here",
    hint: "What's going on right now, and what made you look for something like this when you did.",
    required: true,
  },
  {
    slug: "history",
    label: "Your history with this",
    hint: "How long this has been around, whether it comes and goes, and what it's looked like before now.",
    required: true,
  },
  {
    slug: "care",
    label: "Support you've had before",
    hint: "Therapy, counselling, medication, or anything else you've tried — what it was and how it went.",
    required: false,
  },
  {
    slug: "risk",
    label: "Safety",
    hint: "Whether thoughts of hurting yourself are part of this, now or in the past, so the right support is there when it matters.",
    required: true,
  },
  {
    slug: "context",
    label: "Your day-to-day",
    hint: "Work, study, where you live, how your days are shaped, how you've been sleeping.",
    required: false,
  },
  {
    slug: "support",
    label: "People around you",
    hint: "Who you're close to, who knows what you're going through, and who you can lean on.",
    required: false,
  },
  {
    slug: "coping",
    label: "What helps, what doesn't",
    hint: "What you already reach for on a hard day, and what you've found makes it worse.",
    required: false,
  },
  {
    slug: "goals",
    label: "What you're hoping for",
    hint: "What would be different if this were going well — in your own words, not a target.",
    required: true,
  },
] as const;

/** Every topic slug, in interview order. */
export const INTAKE_TOPIC_SLUGS: readonly string[] = INTAKE_TOPICS.map((t) => t.slug);

/** The slugs that gate completion — see `isIntakeComplete`. */
export const REQUIRED_INTAKE_TOPIC_SLUGS: readonly string[] = INTAKE_TOPICS.filter(
  (t) => t.required,
).map((t) => t.slug);

/** Look a topic up by slug. Undefined for an unknown slug — a note stored
 * under a since-removed topic shouldn't throw when the page renders it. */
export function findIntakeTopic(slug: string): IntakeTopic | undefined {
  return INTAKE_TOPICS.find((t) => t.slug === slug);
}

/**
 * The single definition of "the intake is done": every required topic has a
 * note. Shared by the prompt builder (which tells the model what's left) and
 * `intake_complete` (which refuses to stamp completion early), so the model
 * can't talk itself into finishing a conversation that never asked about
 * safety.
 *
 * Unknown slugs are ignored rather than counted, so a stale note can't satisfy
 * a requirement it was never about.
 */
export function isIntakeComplete(coveredSlugs: readonly string[]): boolean {
  const covered = new Set(coveredSlugs);
  return REQUIRED_INTAKE_TOPIC_SLUGS.every((slug) => covered.has(slug));
}

/** The topics still to cover, in interview order — what the prompt builder
 * hands the model so a resumed intake picks up where it stopped rather than
 * starting the interview again. */
export function remainingIntakeTopics(coveredSlugs: readonly string[]): IntakeTopic[] {
  const covered = new Set(coveredSlugs);
  return INTAKE_TOPICS.filter((t) => !covered.has(t.slug));
}
