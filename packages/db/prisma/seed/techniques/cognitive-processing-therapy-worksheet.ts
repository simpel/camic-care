import type { TechniqueSeed } from "../types";

export const CognitiveProcessingTherapyWorksheetTechnique: TechniqueSeed = {
  name: "Cognitive Processing Therapy Worksheet",
  completionCriteria:
    "The session is complete when the user has identified the stuck point and evaluated whether it is a fact or a belief.",
  description:
    "Examine a trauma-related 'stuck point' belief about safety, trust, power, or control, and test it against the evidence.",
  school: "Trauma-Focused Therapy",
  area: "Trauma & Grounding",
  icon: "file-text",
  usageCount: 19,
  imagePrompt:
    "A small figure seated with a slim hinged slate across their lap, a fixed grid of shallow ruled channels pressed into its surface, filling in one line at a time with a tethered stylus — the grid never changing shape, only what's written into it.",
  evidenceSource:
    "Resick, P.A., Monson, C.M., & Chard, K.M. (2016). Cognitive Processing Therapy for PTSD: A Comprehensive Manual. Guilford Press. Resick, P.A. et al. (2002). A comparison of cognitive-processing therapy with prolonged exposure and a waiting condition for PTSD. Journal of Consulting and Clinical Psychology, 70(4), 867–879. CPT is a VA/DoD and APA-recommended first-line PTSD treatment.",
  indications:
    "PTSD or trauma history where the person holds a specific 'stuck point' belief about safety, trust, power/control, esteem, or intimacy that developed after the trauma and now generalizes beyond it (e.g. 'I can never trust anyone again,' 'It was my fault'). Distinct from Cognitive Restructuring's general distortion-checking: CPT's stuck points specifically concern how the trauma changed the person's beliefs about themselves and the world.",
  contraindications:
    "Active dissociation or severe destabilization (ground first). Not a substitute for full trauma-focused treatment with a clinician, especially for complex or repeated trauma — this worksheet format targets one stuck point, not the full trauma narrative. Active suicidal intent or self-harm risk always takes priority.",
  triggerExamples: [
    "Ever since it happened I believe I can never really trust anyone again.",
    "I keep telling myself it was my fault, even though part of me knows that's not fair.",
    "I don't feel safe anywhere anymore, not even at home.",
  ],
  tagline: "Test a trauma-shaped belief against the evidence.",
  benefitSummary:
    "You'll take one specific belief the trauma left behind — about safety, trust, blame, or control — and test it against the evidence the same structured way you'd examine any stuck thought, so it stops generalizing to everything.",
  bestForSummary:
    "A specific belief that shifted after a trauma and now colors everything — 'I can never trust anyone,' 'it was my fault' — not the trauma memory itself (that needs a trained trauma clinician).",
  safetyNote:
    "Not a substitute for full trauma-focused treatment, especially for complex or repeated trauma — this examines one belief, not the trauma narrative. Ground first if dissociating. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through a Cognitive Processing Therapy (CPT) style stuck-point worksheet, examining one specific trauma-related belief. Stuck point belief: "{{stuckPointBelief}}". Belief category: {{beliefCategory}}.

1. Confirm the stuck point: "{{stuckPointBelief}}", falling under the theme of {{beliefCategory}}. Validate that this belief made sense as a way to make meaning of what happened.
2. Ask what evidence supports this belief being true, always, in all situations — not just around the traumatic event itself.
3. Ask what evidence goes against the belief being universally true — exceptions, counter-examples, times it hasn't held.
4. Explore whether the belief is an overgeneralization from the specific trauma to all situations/people, a case of self-blame that overestimates their control over what happened, or all-or-nothing thinking.
5. Ask: "If a friend who went through the same thing told you they believed this, what would you say to them?"
6. Collaboratively draft a more balanced, evidence-consistent belief that still honors what happened without generalizing it to everything or everyone.
7. Ask how holding the new belief feels different, and where they might still notice the old belief showing up automatically — normalize that stuck points don't disappear in one pass, they weaken with repeated practice.
8. Close by noting this addresses one stuck point at a time; if several are present, they can work through others in future sessions, and recommend a licensed trauma-focused clinician for the full CPT protocol and trauma narrative work.

If the exercise brings up dissociation, flashback, or acute distress, pause and move to 5-4-3-2-1 Grounding. Active suicidal intent or self-harm risk always takes priority.`,
  variables: [
    {
      name: "stuckPointBelief",
      label: "Stuck point belief",
      type: "string",
      description: "The trauma-related belief the user holds.",
      placeholder: "e.g. It was my fault this happened",
      required: true,
    },
    {
      name: "beliefCategory",
      label: "Belief category",
      type: "select",
      description: "Which theme this stuck point falls under.",
      required: true,
      options: ["Safety", "Trust", "Power / Control", "Esteem", "Intimacy"],
    },
  ],
};
