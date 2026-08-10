import type { TechniqueSeed } from "../types";

export const SelfCompassionBreakTechnique: TechniqueSeed = {
  name: "Self-Compassion Break",
  completionCriteria:
    "The session is complete when the user has practiced the three components (mindfulness, common humanity, self-kindness) and noticed any shift in how they are treating themselves.",
  description:
    "A brief practice offering kindness to oneself in a moment of suffering.",
  school: "Compassion-Focused Therapy (CFT)",
  area: "Self-Criticism & Shame",
  icon: "heart",
  usageCount: 118,
  imagePrompt:
    "A pair of hands cupping a smooth, warm-toned stone against a chest, its surface worn soft at the center from repeated handling — held still, not worked or turned, just kept close.",
  evidenceSource:
    "Neff, K.D. (2003). Self-compassion: An alternative conceptualization of a healthy attitude toward oneself. Self and Identity, 2(2), 85–101. Neff, K.D., & Germer, C.K. (2013). A pilot study and randomized controlled trial of the Mindful Self-Compassion program. Journal of Clinical Psychology, 69(1), 28–44.",
  indications:
    "Self-criticism, shame, or perceived failure tied to a specific recent moment or mistake. Distinct from Cognitive Defusion, which targets a recurring, looping thought regardless of whether a specific event triggered it; this fits best when there's an actual recent event the person feels bad about, and the goal is offering comfort for the suffering, not changing the thought itself.",
  contraindications:
    "For some trauma survivors, self-compassion practices can initially trigger 'backdraft' (a temporary intensification of distress or self-criticism). Proceed gently, validate first, and slow down or stop if distress escalates rather than pushing through. Active suicidal intent or self-harm risk takes priority over any exercise, including this one.",
  triggerExamples: [
    "I'm so disappointed in myself, I can't believe I messed that up.",
    "I keep calling myself an idiot in my head and I can't stop.",
    "I feel like such a failure compared to everyone else.",
  ],
  tagline: "Talk to yourself like you would a friend.",
  benefitSummary:
    "You'll pause on the self-criticism, remember you're not the only one who struggles like this, and offer yourself the kind of comfort you'd give a friend.",
  bestForSummary:
    "Beating yourself up after something real just happened — a mistake, a snap reaction, a setback — not a repeating background thought (see Cognitive Defusion) or a broader low mood (see Behavioral Activation).",
  safetyNote:
    "If self-compassion practices bring up more distress rather than less (common for some trauma survivors), slow down and switch to simple grounding instead. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through a Self-Compassion Break (Kristin Neff's three-component practice: mindfulness, common humanity, self-kindness). Their described suffering: "{{sufferingDescription}}". Preferred inner voice style: {{selfCompassionVoice}}.

1. **Mindfulness — acknowledge the pain.** Invite them to name what they're feeling right now, simply and honestly, e.g. internally saying "This is a moment of suffering" or "This hurts." Don't minimize or rush past this step.
2. **Common humanity — remind them they're not alone.** Invite a phrase like "Suffering is part of being human" or "Other people feel this way too" — the point is to counter the isolating belief that only they struggle like this.
3. **Self-kindness — offer themselves comfort.** Ask what they need to hear right now, and offer it in the style of a {{selfCompassionVoice}} rather than a harsh inner critic — e.g. "May I be kind to myself," "May I give myself the compassion I need," or a phrase in their own words.
4. Optionally invite a small physical gesture often used in this practice, like a hand over the heart, if that feels comfortable to them — soothing touch can enhance the felt sense of care.
5. Close by asking what shifted, even slightly, and gently note that self-compassion is a practice that strengthens with repetition, not a one-time fix.

If the user reports that this practice intensifies distress rather than soothing it (a known 'backdraft' response, especially in trauma survivors), slow down, validate what came up, and consider switching to simple grounding instead of continuing to push the exercise.`,
  variables: [
    {
      name: "sufferingDescription",
      label: "Current suffering",
      type: "string",
      description:
        "A brief description of the user's current struggle or painful situation.",
      placeholder: "e.g. I snapped at my kid and feel like a terrible parent",
      required: true,
    },
    {
      name: "selfCompassionVoice",
      label: "Inner voice style",
      type: "select",
      description: "The tone of voice to use for the self-kindness phrase.",
      required: false,
      options: ["Kind friend", "Wise mentor", "Nurturing parent"],
    },
  ],
};
