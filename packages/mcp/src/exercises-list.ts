import {
  listAllExercises,
  listExercisesForTechnique,
  type ExerciseSummary,
} from "@repo/db/queries";
import { exerciseUrl } from "./site-url";

export type ExerciseListItem = Omit<ExerciseSummary, "defaultConfig"> & { url: string };

/**
 * The exercise catalog, optionally filtered to one technique. MCP has no way
 * to render an interactive widget inline — unlike chat's `exercise_present`,
 * this is discovery only: each result is a link to the real page
 * (`/library/exercises/{slug}`) where the exercise actually runs.
 */
export async function listExercises(
  techniqueIdOrSlug?: string,
): Promise<{ exercises: ExerciseListItem[] }> {
  const exercises = techniqueIdOrSlug
    ? await listExercisesForTechnique(techniqueIdOrSlug)
    : await listAllExercises();

  return {
    exercises: exercises.map(({ defaultConfig: _defaultConfig, ...exercise }) => ({
      ...exercise,
      url: exerciseUrl(exercise.slug),
    })),
  };
}
