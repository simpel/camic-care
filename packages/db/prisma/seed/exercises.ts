import { Prisma, prisma } from "../../src/index";

export type ExerciseSeed = {
  slug: string;
  name: string;
  description: string;
  category: string;
  /** Typed as Prisma's own JSON input rather than `Record<string, unknown>`,
   * which isn't assignable to it. This file had never been type-checked — the
   * package's tsconfig only included `src` and `generated`, so the whole
   * `prisma/` tree was invisible to it. */
  defaultConfig?: Prisma.InputJsonObject;
  techniqueSlugs: string[];
};

const EXERCISES: ExerciseSeed[] = [
  {
    slug: "thought-record-matrix",
    name: "Thought Reframing Matrix",
    description: "Step-by-step CBT worksheet to log automatic thoughts, identify cognitive distortions, analyze evidence, and form balanced alternative thoughts.",
    category: "CBT",
    techniqueSlugs: [
      "cognitive-restructuring",
      "abc-model-disputing",
      "cognitive-processing-therapy-worksheet",
    ],
  },
  {
    slug: "grounding-54321-board",
    name: "5-4-3-2-1 Sensory Grounding Board",
    description: "Interactive sensory card stack guiding 5 things seen, 4 felt, 3 heard, 2 smelled, and 1 tasted to regulate acute anxiety and sensory overload.",
    category: "Somatic",
    techniqueSlugs: [
      "5-4-3-2-1-grounding",
      "stopp-skill",
      "emdr-resource-installation",
    ],
  },
  {
    slug: "breathing-pacer",
    name: "Paced Breathing & Coherence Pacer",
    description: "Visual breathing circle with customizable cadences (Box 4-4-4-4, 4-7-8, Coherence 5.5s) for autonomic nervous system calming.",
    category: "Somatic",
    techniqueSlugs: [
      "diaphragmatic-breathing",
      "tipp-skill",
      "stopp-skill",
    ],
  },
  {
    slug: "suds-distress-thermometer",
    name: "SUDs Distress Thermometer",
    description: "Subjective Units of Distress (0-100) tracker with distress zones, exposure holding timer, and post-exposure drop visualization.",
    category: "CBT",
    techniqueSlugs: [
      "graded-exposure-hierarchy",
      "exposure-and-response-prevention",
      "written-exposure-therapy",
      "emdr-resource-installation",
      "progressive-muscle-relaxation",
    ],
  },
];

export async function seedExercises() {
  let links = 0;

  for (const seed of EXERCISES) {
    const exerciseRecord = await prisma.exercise.upsert({
      where: { slug: seed.slug },
      update: {
        name: seed.name,
        description: seed.description,
        category: seed.category,
        defaultConfig: seed.defaultConfig ?? {},
      },
      create: {
        id: `exercise-${seed.slug}`,
        slug: seed.slug,
        name: seed.name,
        description: seed.description,
        category: seed.category,
        defaultConfig: seed.defaultConfig ?? {},
      },
    });

    for (const techSlug of seed.techniqueSlugs) {
      const technique = await prisma.technique.findUnique({
        where: { slug: techSlug },
        select: { id: true },
      });

      if (technique) {
        await prisma.techniqueExercise.upsert({
          where: {
            techniqueId_exerciseId: {
              techniqueId: technique.id,
              exerciseId: exerciseRecord.id,
            },
          },
          update: {},
          create: {
            techniqueId: technique.id,
            exerciseId: exerciseRecord.id,
          },
        });
        links++;
      }
    }
  }

  // Logged because this seeder had no callers for its entire existence and the
  // silence is how that stayed invisible: `/library/exercises` was empty and
  // `exercise_present` could never present anything, while every seed run looked
  // completely normal. A seeder that says nothing cannot be noticed missing.
  console.log(`Seeded ${EXERCISES.length} exercises with ${links} technique links.`);
}
