import { prisma, type IntakeStatus } from "../index";
import { resolveProfileId } from "./profile";

export type { IntakeStatus };

/** Where a note's current text came from: the intake conversation, or the
 * person editing it themselves on /profile/intake. Stored as a plain String
 * (see schema.prisma) — this union is the app-level contract. */
export type IntakeNoteSource = "model" | "user";

export type IntakeNoteRecord = {
  topic: string;
  content: string;
  source: string;
  updatedAt: Date;
};

/** Everything the prompt builder, the chat tools, and /profile/intake need
 * about a person's intake — one read, since the chat route wants all of it on
 * every turn. */
export type IntakeState = {
  status: IntakeStatus;
  name: string | null;
  birthYear: number | null;
  pronouns: string | null;
  occupation: string | null;
  notes: IntakeNoteRecord[];
  formulation: string | null;
  formulationUpdatedAt: Date | null;
  formulationStale: boolean;
};

const NOTE_SELECT = {
  topic: true,
  content: true,
  source: true,
  updatedAt: true,
} as const;

/**
 * Read a person's whole intake state. Notes come back in insertion order
 * rather than topic order: the caller that cares about order (the prompt
 * builder, the page) sorts against `INTAKE_TOPICS` in @repo/ai, which is the
 * only place the interview's ordering is defined.
 */
export async function getIntakeState(userId: string): Promise<IntakeState> {
  const profileId = await resolveProfileId(userId);
  const profile = await prisma.profile.findUniqueOrThrow({
    where: { id: profileId },
    select: {
      intakeStatus: true,
      name: true,
      birthYear: true,
      pronouns: true,
      occupation: true,
      formulation: true,
      formulationUpdatedAt: true,
      formulationStale: true,
      intakeNotes: { select: NOTE_SELECT, orderBy: { createdAt: "asc" } },
    },
  });
  return {
    status: profile.intakeStatus,
    name: profile.name,
    birthYear: profile.birthYear,
    pronouns: profile.pronouns,
    occupation: profile.occupation,
    notes: profile.intakeNotes,
    formulation: profile.formulation,
    formulationUpdatedAt: profile.formulationUpdatedAt,
    formulationStale: profile.formulationStale,
  };
}

export type ProfileFactsInput = {
  name?: string | null;
  birthYear?: number | null;
  pronouns?: string | null;
  occupation?: string | null;
};

/** Oldest plausible birth year — anything outside this and the current year
 * is a model misreading "I'm 34" as a year, or a typo in the form. Rejected
 * rather than clamped: a wrong age silently written into the file someone
 * reads about themselves is worse than the field staying empty. */
const MIN_BIRTH_YEAR = 1900;

export function isPlausibleBirthYear(year: number): boolean {
  return (
    Number.isInteger(year) && year >= MIN_BIRTH_YEAR && year <= new Date().getFullYear()
  );
}

/**
 * Patch the structured facts. Omitted keys are left alone (so a tool call
 * carrying only a name never blanks out a stored age); an explicit `null`
 * clears the field, which is how the page's empty input erases something.
 *
 * `name` is mirrored onto every `User` row for the profile, the same way the
 * old `completeOnboarding` did — `Profile.name` stays canonical, the mirror
 * just keeps any auth-level display of `user.name` from disagreeing with it.
 *
 * Setting any fact marks the formulation stale: age and occupation are part
 * of the injected preface, so a correction should reach the model without
 * waiting for a note to change too.
 */
export async function saveProfileFacts(
  userId: string,
  facts: ProfileFactsInput,
): Promise<void> {
  const profileId = await resolveProfileId(userId);

  if (facts.birthYear != null && !isPlausibleBirthYear(facts.birthYear)) {
    throw new Error(`saveProfileFacts: implausible birthYear ${facts.birthYear}`);
  }

  const data: Record<string, unknown> = { formulationStale: true };
  if ("name" in facts) data.name = facts.name;
  if ("birthYear" in facts) data.birthYear = facts.birthYear;
  if ("pronouns" in facts) data.pronouns = facts.pronouns;
  if ("occupation" in facts) data.occupation = facts.occupation;

  const writes: Promise<unknown>[] = [
    prisma.profile.update({ where: { id: profileId }, data }),
  ];
  if (typeof facts.name === "string" && facts.name.trim()) {
    writes.push(
      prisma.user.updateMany({ where: { profileId }, data: { name: facts.name } }),
    );
  }
  await Promise.all(writes);
}

export type SaveIntakeNoteInput = {
  topic: string;
  content: string;
  source?: IntakeNoteSource;
  changeReason?: string;
};

/**
 * Upsert the note for one topic. Deliberately last-write-wins on
 * (profileId, topic): revisiting a topic corrects the record rather than
 * appending a second, contradictory account of the same thing.
 *
 * Automatically writes an append-only snapshot to `IntakeNoteRevision`
 * for full auditability and clinical timeline tracking.
 *
 * Also nudges a `not_started` intake into `in_progress`, so the first saved
 * note is what starts the interview rather than a separate call to say so,
 * and marks the formulation stale for the next regeneration.
 */
export async function saveIntakeNote(
  userId: string,
  { topic, content, source = "model", changeReason = "user_edit" }: SaveIntakeNoteInput,
): Promise<void> {
  const profileId = await resolveProfileId(userId);
  await prisma.$transaction([
    prisma.intakeNote.upsert({
      where: { profileId_topic: { profileId, topic } },
      create: { profileId, topic, content, source },
      update: { content, source },
    }),
    prisma.intakeNoteRevision.create({
      data: {
        profileId,
        topic,
        content,
        changeReason,
      },
    }),
    prisma.profile.update({
      where: { id: profileId },
      data: { formulationStale: true },
    }),
    // Only promotes not_started → in_progress. A completed intake stays
    // completed when someone edits a note a year later.
    prisma.profile.updateMany({
      where: { id: profileId, intakeStatus: "not_started" },
      data: { intakeStatus: "in_progress" },
    }),
  ]);
}

/**
 * Remove the note for one topic entirely — what emptying a field on
 * /profile/intake does.
 *
 * Deleting rather than storing an empty string is the point: a note's
 * *existence* is what marks a topic covered, so a blank one would leave the
 * intake looking answered while telling the model nothing. Cleared this way,
 * the topic goes back on the agenda and gets asked about again.
 */
export async function deleteIntakeNote(userId: string, topic: string): Promise<void> {
  const profileId = await resolveProfileId(userId);
  await prisma.$transaction([
    prisma.intakeNote.deleteMany({ where: { profileId, topic } }),
    prisma.intakeNoteRevision.create({
      data: {
        profileId,
        topic,
        content: "",
        changeReason: "deleted",
      },
    }),
    prisma.profile.update({
      where: { id: profileId },
      data: { formulationStale: true },
    }),
  ]);
}

export type IntakeNoteRevisionRecord = {
  id: string;
  topic: string;
  content: string;
  changeReason: string;
  createdAt: Date;
};

/**
 * List the audit trail of intake note revisions for a user, optionally filtered by topic.
 * Sorted chronologically descending (newest first).
 */
export async function listIntakeNoteRevisions(
  userId: string,
  topic?: string,
): Promise<IntakeNoteRevisionRecord[]> {
  const profileId = await resolveProfileId(userId);
  const revisions = await prisma.intakeNoteRevision.findMany({
    where: {
      profileId,
      ...(topic ? { topic } : {}),
    },
    select: {
      id: true,
      topic: true,
      content: true,
      changeReason: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return revisions;
}

/** The topic slugs this person already has a note for — what
 * `isIntakeComplete` / `remainingIntakeTopics` (@repo/ai) are asked about. */
export async function getCoveredIntakeTopics(userId: string): Promise<string[]> {
  const profileId = await resolveProfileId(userId);
  const notes = await prisma.intakeNote.findMany({
    where: { profileId },
    select: { topic: true },
  });
  return notes.map((n) => n.topic);
}

/**
 * Close the intake. Stamps `onboardedAt` alongside it — there's no separate
 * onboarding step anymore, so the two move together and anything still
 * reading `onboardedAt` keeps working.
 *
 * Idempotent: re-completing an already-complete intake leaves the original
 * timestamps alone, so a model calling the tool twice doesn't rewrite when
 * someone was first known.
 */
export async function completeIntake(userId: string): Promise<void> {
  const profileId = await resolveProfileId(userId);
  const now = new Date();
  await prisma.profile.updateMany({
    where: { id: profileId, intakeStatus: { not: "complete" } },
    data: {
      intakeStatus: "complete",
      intakeCompletedAt: now,
      onboardedAt: now,
      formulationStale: true,
    },
  });
}

/**
 * Store a freshly generated formulation and clear the stale flag. Takes a
 * `profileId` rather than a `userId` — the only caller is the background
 * regeneration in @repo/ai, which already resolved one.
 */
export async function saveFormulation(
  profileId: string,
  formulation: string,
): Promise<void> {
  await prisma.profile.update({
    where: { id: profileId },
    data: {
      formulation,
      formulationUpdatedAt: new Date(),
      formulationStale: false,
    },
  });
}
