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

// The public-facing entry point into the technique catalog — one editorial
// page per area (apps/web/app/areas/[slug]/page.tsx), heroBody weaving in
// the area's own techniques by name rather than just listing them.
const AREAS = [
  {
    name: "Anxiety",
    slug: "anxiety",
    icon: "Waves",
    description: "Techniques targeting excessive worry, fear, and anticipatory anxiety.",
    heroBody:
      "Anxiety rarely arrives as one clean feeling — it's a racing thought, a tight chest, a "
      + "night spent rehearsing conversations that haven't happened yet. It tends to grow by "
      + "avoidance: the more a worry gets sidestepped, the bigger it looks the next time it "
      + "shows up.\n\n"
      + "The techniques here work on both ends of that loop. Cognitive Restructuring slows "
      + "down the spiral of worry itself, giving you a structured way to catch a thought, "
      + "weigh the evidence for it, and land somewhere more accurate than \"worst case.\" "
      + "Graded Exposure Hierarchy works on the avoidance side — building a ladder of "
      + "manageable steps toward whatever's being avoided, so confidence is built in small, "
      + "real increments instead of forced all at once.\n\n"
      + "Neither asks you to talk yourself out of feeling anxious. They give the anxious "
      + "thought somewhere to go.",
  },
  {
    name: "Depression",
    slug: "depression",
    icon: "Sunrise",
    description: "Techniques targeting low mood, withdrawal, and loss of activity.",
    heroBody:
      "Low mood has a way of shrinking the world. Things that used to matter start to feel "
      + "pointless, so they get skipped, and the skipping makes the low mood a little heavier "
      + "— a slow withdrawal that's hard to notice from the inside.\n\n"
      + "Behavioral Activation works from the outside in: rather than waiting to feel "
      + "motivated before doing something, it starts with one small, deliberately chosen "
      + "action and lets the feeling follow. It's less about forcing positivity and more "
      + "about interrupting the withdrawal loop with something concrete and doable — a walk, "
      + "a call, five minutes of a hobby that's been sitting untouched.\n\n"
      + "The goal isn't to feel good immediately. It's to put one thing back in the world "
      + "that was quietly falling out of it.",
  },
  {
    name: "Stress & Relaxation",
    slug: "stress-relaxation",
    icon: "Leaf",
    description: "Techniques that reduce physiological arousal and general life stress.",
    heroBody:
      "Stress isn't only a thought — it's a body running hot: shallow breath, tense "
      + "shoulders, a nervous system that hasn't gotten the signal to stand down. Talking "
      + "through a stressful day helps, but sometimes the more direct route is through the "
      + "body itself.\n\n"
      + "Progressive Muscle Relaxation works by deliberately tensing and releasing muscle "
      + "groups in sequence, giving you a felt, physical contrast between \"tense\" and "
      + "\"relaxed\" that's easier to recognize and return to later. Diaphragmatic Breathing "
      + "targets the same system from the breath — slow, belly-deep breathing that directly "
      + "engages the body's relaxation response, often within minutes.\n\n"
      + "Both are less about eliminating stress and more about giving your body a reliable "
      + "way back to baseline when it's run hot for too long.",
  },
  {
    name: "Trauma & Grounding",
    slug: "trauma-grounding",
    icon: "Anchor",
    description: "Techniques that stabilize the present moment during dissociation or overwhelming distress.",
    heroBody:
      "When distress or a trauma response gets loud enough, the present moment can start to "
      + "feel far away — a kind of overwhelm or dissociation that makes it hard to trust "
      + "where you are or what's actually happening right now.\n\n"
      + "5-4-3-2-1 Grounding is built for exactly that moment. It walks the senses through a "
      + "fixed sequence — five things you can see, four you can touch, three you can hear, "
      + "and so on — anchoring attention back in the room you're actually in, not the one "
      + "the distress is describing. It doesn't ask you to process anything or make sense of "
      + "what happened; it just asks you to notice what's true right now.\n\n"
      + "It's a technique for stabilizing first, understanding later.",
  },
  {
    name: "Emotion Regulation",
    slug: "emotion-regulation",
    icon: "Gauge",
    description: "Techniques that help manage the intensity and expression of emotional responses.",
    heroBody:
      "Strong emotions aren't the problem — what they do to judgment in the moment often is. "
      + "A wave of anger or hurt can make the next ten minutes' worth of decisions for you, "
      + "long before you've had a chance to think them through.\n\n"
      + "The STOPP Skill puts a deliberate pause between the trigger and the reaction: stop, "
      + "take a breath, observe what's actually happening, pull back for perspective, then "
      + "proceed — a structured beat that keeps the wave from making the decision "
      + "unsupervised. Cognitive Defusion works alongside it, creating distance from a "
      + "thought (\"I'm having the thought that...\") so it can be observed rather than "
      + "instantly believed and acted on.\n\n"
      + "Together they're less about suppressing an emotion and more about widening the gap "
      + "between feeling it and being run by it.",
  },
  {
    name: "Distress Tolerance",
    slug: "distress-tolerance",
    icon: "LifeBuoy",
    description: "Techniques for surviving acute crisis-level distress without making it worse.",
    heroBody:
      "Some moments aren't about understanding or working through anything — they're about "
      + "getting through the next few minutes without the distress escalating further. "
      + "That's a different job than most therapy techniques are built for.\n\n"
      + "The TIPP Skill is built specifically for crisis-level intensity: fast, physiological "
      + "tools — temperature change, intense exercise, paced breathing, paired muscle "
      + "relaxation — that work directly on the body's stress response when it's too high "
      + "for a thought-based technique to reach. It's a short-term circuit breaker, not a "
      + "long-term fix, and that's the point.\n\n"
      + "Once the intensity has come down, the techniques under Emotion Regulation and "
      + "Stress & Relaxation are usually the next useful step.",
  },
  {
    name: "Self-Criticism & Shame",
    slug: "self-criticism-shame",
    icon: "Heart",
    description: "Techniques that address harsh self-judgment and shame with self-compassion.",
    heroBody:
      "The inner voice after a mistake is often far harsher than anything a friend would "
      + "say — and that harshness can feel like accountability, even when it's really just "
      + "shame on repeat.\n\n"
      + "The Self-Compassion Break offers a different response: a brief, structured pause "
      + "that names the difficulty, recognizes it as part of a shared human experience "
      + "rather than a personal failing, and deliberately offers yourself the same kindness "
      + "you'd offer someone else in the same spot. It isn't about letting yourself off the "
      + "hook — it's about responding to a setback in a way that actually makes the next "
      + "step easier to take.\n\n"
      + "Self-compassion, used this way, tends to hold people more accountable than "
      + "self-criticism ever did.",
  },
];

export async function seedSchoolsAndAreas() {
  for (const school of SCHOOLS) {
    await prisma.school.upsert({
      where: { name: school.name },
      update: { description: school.description },
      create: school,
    });
  }

  for (const area of AREAS) {
    await prisma.area.upsert({
      where: { name: area.name },
      update: {
        slug: area.slug,
        description: area.description,
        heroBody: area.heroBody,
        icon: area.icon,
      },
      create: area,
    });
  }

  console.log(`Seeded ${SCHOOLS.length} schools, ${AREAS.length} areas.`);
}
