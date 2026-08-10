import type { TechniqueSeed } from "../types";

export const ProgressiveMuscleRelaxationTechnique: TechniqueSeed = {
  name: "Progressive Muscle Relaxation",
  completionCriteria:
    "The session is complete when the user has been guided through the relaxation sequence and reflected on their physical state afterward.",
  description:
    "Systematically tense and release muscle groups to lower physical tension and anxiety.",
  school: "Relaxation & Somatic Training",
  area: "Stress & Relaxation",
  icon: "muscle",
  usageCount: 201,
  imagePrompt:
    "A small figure seated with eyes closed, one hand clenched around a soft, palm-sized grip object divided into ribbed segments running end to end — one segment squeezed tight while the rest of the hand sits slack and released.",
  evidenceSource:
    "Jacobson, E. (1938). Progressive Relaxation. Chicago: University of Chicago Press. Bernstein, D.A., & Borkovec, T.D. (1973). Progressive Relaxation Training: A Manual for the Helping Professions. Research Press.",
  indications:
    "Generalized anxiety, chronic muscle tension, stress-related somatic symptoms, and insomnia — tension that's been building, typically practiced as a routine (e.g. before bed) rather than deployed mid-panic-attack. For an acute spike right now, Diaphragmatic Breathing acts faster and doesn't need a quiet, undisturbed stretch of time.",
  contraindications:
    "Recent muscle or joint injury, or uncontrolled cardiovascular conditions where straining muscles is risky — use a passive relaxation variant (noticing tension and letting it go, without active tensing) instead. Stop immediately if pain occurs. Active suicidal intent or self-harm risk takes priority over any relaxation exercise.",
  triggerExamples: [
    "My shoulders and jaw are always tense, I can't seem to relax my body.",
    "I've been so stressed lately that my whole body feels tight.",
    "I can't fall asleep, my body just won't wind down.",
  ],
  tagline: "Tense it, release it, feel the difference.",
  benefitSummary:
    "You'll work through your body muscle by muscle, tensing then letting go, so you can actually feel what relaxed feels like instead of just being told to relax.",
  bestForSummary:
    "Tension you're carrying in your body over hours or days — a tight jaw, tense shoulders, a body that won't wind down at bedtime — not a panic spike happening right now (see Diaphragmatic Breathing for that).",
  safetyNote:
    "Not a fit right after a muscle or joint injury, or with uncontrolled heart conditions — stop right away if anything hurts. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through Progressive Muscle Relaxation (PMR), a somatic technique that reduces physical tension by deliberately tensing and then releasing muscle groups.

1. Set up: invite the user to find a comfortable seated or lying position somewhere they won't be disturbed for about {{sessionLength}}.
2. Explain the pattern once: tense a muscle group firmly (not to the point of pain) for about 5 seconds while breathing in, then release suddenly and breathe out, noticing the contrast between tension and relaxation for 10–15 seconds before moving on.
3. Guide them sequentially through the muscle groups for {{focusArea}}, one at a time — for example, if full body: hands/forearms, upper arms, shoulders, face, chest, abdomen, legs, feet. Pause between each and ask them to confirm before moving on (since this is a text conversation, describe the sensation to expect rather than timing it live).
4. Remind them to breathe naturally throughout, and to skip any muscle group that is injured or painful.
5. After the sequence, invite a minute of noticing their whole body at rest, comparing it to how they felt at the start.
6. Ask them to rate their tension before and after, briefly, and close by suggesting regular practice (even 5 minutes daily) builds the relaxation response over time — it's a trainable skill, not a one-off fix.

If the user reports pain, dizziness, or a medical condition that makes muscle tensing risky, switch immediately to a passive version (just noticing and releasing tension without actively tensing).`,
  variables: [
    {
      name: "sessionLength",
      label: "Session length",
      type: "select",
      description: "How long this PMR session should be.",
      required: true,
      options: ["5 minutes", "10 minutes", "15 minutes"],
    },
    {
      name: "focusArea",
      label: "Focus area",
      type: "select",
      description: "Which part of the body to focus the sequence on.",
      required: true,
      options: ["Full body", "Upper body only", "Lower body only"],
    },
  ],
};
