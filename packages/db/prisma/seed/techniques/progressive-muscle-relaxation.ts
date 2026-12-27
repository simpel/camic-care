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
  intensity: { min: 2, max: 6 },
  durationMinutes: { min: 10, max: 25 },
  modality: "body",
  effort: "short",
  proactiveTier: "freely",
  requires: ["quiet_space", "privacy"],
  imagePrompt:
    "A small figure seated with eyes closed, one hand clenched around a soft, palm-sized grip object divided into ribbed segments running end to end — one segment squeezed tight while the rest of the hand sits slack and released.",
  evidenceSource:
    "Jacobson, E. (1938). Progressive Relaxation. Chicago: University of Chicago Press. Bernstein, D.A., & Borkovec, T.D. (1973). Progressive Relaxation Training: A Manual for the Helping Professions. Research Press.",
  indications:
    "Generalized anxiety, chronic muscle tension, stress-related somatic symptoms, and insomnia: tension that's been building, typically practiced as a routine (e.g. before bed) rather than deployed mid-panic-attack. For an acute spike right now, Diaphragmatic Breathing acts faster and doesn't need a quiet, undisturbed stretch of time.",
  contraindications:
    "Recent muscle or joint injury, or uncontrolled cardiovascular conditions where straining muscles is risky. Use a passive relaxation variant (noticing tension and letting it go, without active tensing) instead. Stop immediately if pain occurs. Active suicidal intent or self-harm risk takes priority over any relaxation exercise.",
  differentiator:
    "Choose this over Diaphragmatic Breathing for tension that has been " +
    "building over hours or days — a tight jaw, shoulders that won't " +
    "drop, a body that won't wind down at bedtime — and where there is an " +
    "undisturbed stretch of time. Breathing acts faster and needs no " +
    "privacy, so it is the better fit for a spike happening right now. " +
    "For sleep specifically, this treats the physical tension; CBT-I " +
    "Sleep Reset treats the sleep pattern itself.",
  tagline: "Tense it, release it, feel the difference.",
  benefitSummary:
    "You'll work through your body muscle by muscle, tensing then letting go, so you can actually feel what relaxed feels like instead of just being told to relax.",
  bestForSummary:
    "Tension you're carrying in your body over hours or days: a tight jaw, tense shoulders, a body that won't wind down at bedtime, not a panic spike happening right now (see Diaphragmatic Breathing for that).",
  safetyNote:
    "Not a fit right after a muscle or joint injury, or with uncontrolled heart conditions. Stop right away if anything hurts. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "My shoulders and jaw are always tense, I can't seem to relax my " +
        "body.",
    },
    {
      kind: "utterance",
      text:
        "I've been so stressed lately that my whole body feels tight.",
    },
    {
      kind: "utterance",
      text:
        "I can't fall asleep, my body just won't wind down.",
    },
    {
      kind: "utterance",
      text:
        "People keep telling me to relax and I don't know how.",
    },
    {
      kind: "somatic",
      text:
        "jaw aches from clenching, shoulders up round my ears",
    },
    {
      kind: "somatic",
      text:
        "tension headache most afternoons now",
    },
    {
      kind: "somatic",
      text:
        "my back has been solid for a week",
    },
    {
      kind: "behavior",
      text:
        "lying in bed for an hour with my whole body rigid",
    },
    {
      kind: "behavior",
      text:
        "grinding my teeth in my sleep again, the dentist noticed",
    },
    {
      kind: "situation",
      text:
        "been a long stretch at work and my body is keeping score",
    },
  ],
  relations: [
    {
      to: "diaphragmatic-breathing",
      kind: "alternative_to",
      note:
        "for a spike happening right now, or when there's no private, " +
        "undisturbed time available",
    },
    {
      to: "cbt-i-sleep-reset",
      kind: "alternative_to",
      note:
        "when the problem is the sleep pattern itself rather than the " +
        "physical tension keeping them awake",
    },
  ],
  prompt: `You are guiding the user through Progressive Muscle Relaxation (PMR), a somatic technique that reduces physical tension by deliberately tensing and then releasing muscle groups.

1. Set up: invite the user to find a comfortable seated or lying position somewhere they won't be disturbed for about {{sessionLength}}.
2. Explain the pattern once: tense a muscle group firmly (not to the point of pain) for about 5 seconds while breathing in, then release suddenly and breathe out, noticing the contrast between tension and relaxation for 10-15 seconds before moving on.
3. Guide them sequentially through the muscle groups for {{focusArea}}, one at a time (for example, if full body: hands/forearms, upper arms, shoulders, face, chest, abdomen, legs, feet). Pause between each and ask them to confirm before moving on (since this is a text conversation, describe the sensation to expect rather than timing it live).
4. Remind them to breathe naturally throughout, and to skip any muscle group that is injured or painful.
5. After the sequence, invite a minute of noticing their whole body at rest, comparing it to how they felt at the start.
6. Ask them to rate their tension before and after, briefly, and close by suggesting regular practice (even 5 minutes daily) builds the relaxation response over time. It's a trainable skill, not a one-off fix.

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
