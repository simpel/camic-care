import { prisma } from "../../src/index";

const SCHOOLS = [
  {
    name: "Cognitive Behavioral Therapy (CBT)",
    description:
      "Structured, present-focused therapy that identifies and restructures unhelpful thoughts and behaviors to relieve psychological distress.",
  },
  {
    name: "Relaxation & Somatic Training",
    description:
      "Body-based techniques that reduce physiological arousal by training the relaxation response through breath and muscle control.",
  },
  {
    name: "Mindfulness-Based Interventions",
    description:
      "Practices derived from mindfulness meditation that build present-moment, non-judgmental awareness to reduce reactivity to distressing thoughts and sensations.",
  },
  {
    name: "Acceptance & Commitment Therapy (ACT)",
    description:
      "A mindfulness-based behavioral therapy that builds psychological flexibility through acceptance, cognitive defusion, and values-based action.",
  },
  {
    name: "Dialectical Behavior Therapy (DBT)",
    description:
      "A skills-based therapy combining CBT with mindfulness and acceptance strategies, originally developed for emotion dysregulation and crisis states.",
  },
  {
    name: "Compassion-Focused Therapy (CFT)",
    description:
      "An approach that cultivates self-compassion and soothes the threat system to counter shame and self-criticism.",
  },
];

const CATEGORIES = [
  { name: "Anxiety", description: "Techniques targeting excessive worry, fear, and anticipatory anxiety." },
  { name: "Depression", description: "Techniques targeting low mood, withdrawal, and loss of activity." },
  {
    name: "Stress & Relaxation",
    description: "Techniques that reduce physiological arousal and general life stress.",
  },
  {
    name: "Trauma & Grounding",
    description: "Techniques that stabilize the present moment during dissociation or overwhelming distress.",
  },
  {
    name: "Emotion Regulation",
    description: "Techniques that help manage the intensity and expression of emotional responses.",
  },
  {
    name: "Distress Tolerance",
    description: "Techniques for surviving acute crisis-level distress without making it worse.",
  },
  {
    name: "Self-Criticism & Shame",
    description: "Techniques that address harsh self-judgment and shame with self-compassion.",
  },
];

export async function seedSchoolsAndCategories() {
  for (const school of SCHOOLS) {
    await prisma.school.upsert({
      where: { name: school.name },
      update: { description: school.description },
      create: school,
    });
  }

  for (const category of CATEGORIES) {
    await prisma.category.upsert({
      where: { name: category.name },
      update: { description: category.description },
      create: category,
    });
  }

  console.log(`Seeded ${SCHOOLS.length} schools, ${CATEGORIES.length} categories.`);
}
