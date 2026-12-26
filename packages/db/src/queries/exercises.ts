import { prisma, type Prisma } from "../index";
import { resolveProfileId } from "./profile";

export type ExerciseSummary = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  defaultConfig: Prisma.JsonValue | null;
};

export type SaveExerciseSubmissionInput = {
  userId: string;
  exerciseSlug: string;
  threadId?: string | null;
  data: Prisma.InputJsonValue;
  summary?: string | null;
  distressDrop?: number | null;
};

/**
 * The full exercise catalog, unfiltered — what `exercises_list` (chat + MCP)
 * returns when called with no `techniqueIdOrSlug`.
 */
export async function listAllExercises(): Promise<ExerciseSummary[]> {
  const exercises = await prisma.exercise.findMany({ orderBy: { name: "asc" } });
  return exercises.map((e) => ({
    id: e.id,
    slug: e.slug,
    name: e.name,
    description: e.description,
    category: e.category,
    defaultConfig: e.defaultConfig,
  }));
}

/**
 * One exercise by slug — the standalone `/library/exercises/[slug]` page's only
 * lookup.
 */
export async function getExerciseBySlug(slug: string): Promise<ExerciseSummary | null> {
  const exercise = await prisma.exercise.findUnique({ where: { slug } });
  if (!exercise) return null;
  return {
    id: exercise.id,
    slug: exercise.slug,
    name: exercise.name,
    description: exercise.description,
    category: exercise.category,
    defaultConfig: exercise.defaultConfig,
  };
}

/**
 * List all exercises accessible to a given technique.
 */
export async function listExercisesForTechnique(
  techniqueIdOrSlug: string
): Promise<ExerciseSummary[]> {
  const technique = await prisma.technique.findFirst({
    where: {
      OR: [{ id: techniqueIdOrSlug }, { slug: techniqueIdOrSlug }],
    },
    select: {
      exercises: {
        select: {
          exercise: true,
        },
      },
    },
  });

  if (!technique) return [];

  return technique.exercises.map((te) => ({
    id: te.exercise.id,
    slug: te.exercise.slug,
    name: te.exercise.name,
    description: te.exercise.description,
    category: te.exercise.category,
    defaultConfig: te.exercise.defaultConfig,
  }));
}

/**
 * Save an exercise submission for a user profile.
 */
export async function saveExerciseSubmission({
  userId,
  exerciseSlug,
  threadId,
  data,
  summary,
  distressDrop,
}: SaveExerciseSubmissionInput) {
  const profileId = await resolveProfileId(userId);

  const exercise = await prisma.exercise.findUnique({
    where: { slug: exerciseSlug },
    select: { id: true },
  });

  if (!exercise) {
    throw new Error(`Exercise with slug "${exerciseSlug}" not found.`);
  }

  const session = threadId
    ? await prisma.practiceSession.findFirst({
        where: { threadId, profileId },
        select: { id: true },
      })
    : null;

  return prisma.exerciseSubmission.create({
    data: {
      profileId,
      sessionId: session?.id ?? null,
      exerciseId: exercise.id,
      threadId: threadId ?? null,
      data,
      summary: summary ?? null,
      distressDrop: distressDrop ?? null,
    },
  });
}

/**
 * Get exercise submission history for a user profile.
 */
export async function getExerciseSubmissionsForProfile({
  userId,
  limit = 20,
  exerciseSlug,
}: {
  userId: string;
  limit?: number;
  exerciseSlug?: string;
}) {
  const profileId = await resolveProfileId(userId);

  return prisma.exerciseSubmission.findMany({
    where: {
      profileId,
      ...(exerciseSlug ? { exercise: { slug: exerciseSlug } } : {}),
    },
    include: {
      exercise: true,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: limit,
  });
}
