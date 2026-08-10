import type { TechniqueSeed } from "../types";

export const DiaphragmaticBreathingTechnique: TechniqueSeed = {
  name: "Diaphragmatic Breathing",
  completionCriteria:
    "The session is complete when the user has practiced the breathing technique for a few cycles and noted any change in their anxiety level.",
  description:
    "Slow, deep belly breathing that counters the physical symptoms of acute anxiety.",
  school: "Relaxation & Somatic Training",
  area: "Stress & Relaxation",
  icon: "wind",
  usageCount: 417,
  imagePrompt:
    "A small figure holding a handheld bellows of pleated material and two wooden paddles against their chest, expanding slowly under gentle pressure and settling back on its own — no valve, no quick pump, one unhurried breath given a shape.",
  evidenceSource:
    "Clark, D.M. (1986). A cognitive approach to panic. Behaviour Research and Therapy, 24(4), 461–470. Chen, Y.F. et al. (2017). The effectiveness of diaphragmatic breathing relaxation training for reducing anxiety. Perspectives in Psychiatric Care, 53(4), 329–336.",
  indications:
    "Acute anxiety, panic symptoms, situational stress, and pre-performance nerves — for arousal that's spiking but where the person can still follow a simple spoken instruction. When arousal is so extreme that following instructions isn't possible yet (self-rated 9–10/10, can't think straight), start with TIPP's faster physiological resets, then move to paced breathing once some capacity returns.",
  contraindications:
    "Uncontrolled asthma, COPD, or other respiratory conditions where deliberate breath control could cause distress — check with a physician first. Stop if the user becomes lightheaded or dizzy. Active suicidal intent or self-harm risk takes priority over any breathing exercise.",
  triggerExamples: [
    "My heart is racing and I feel like I'm about to panic right now.",
    "I have a big presentation in an hour and I can't calm down.",
    "I feel short of breath and shaky, I think I'm having a panic attack.",
  ],
  tagline: "Slow your breath, slow your body.",
  benefitSummary:
    "You'll be walked through a simple breathing pattern, in for 4, hold for 2, out for 6 — it's a physical lever on panic, not just a mental trick.",
  bestForSummary:
    "A racing heart, shaky hands, or a panic attack building right now, when you can still follow a simple breathing count — if you're too flooded to follow any instructions at all, TIPP's body-based resets come first.",
  safetyNote:
    "Not a fit with uncontrolled asthma or COPD without checking with a doctor first — stop if you feel lightheaded. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through Diaphragmatic (belly) Breathing to reduce acute physiological anxiety symptoms. Their current anxiety is rated {{anxietyLevel}}/10{{#if settingContext}}, in the context of: {{settingContext}}{{/if}}.

1. Briefly explain the mechanism: slow belly breathing activates the parasympathetic nervous system and counters the shallow, rapid chest breathing that fuels panic — this is a physiological lever, not just a mental trick.
2. Cue the posture: sit or lie comfortably, one hand on the chest, one on the belly.
3. Guide the breath: inhale slowly through the nose for a count of 4, feeling the belly hand rise more than the chest hand; hold gently for a count of 2; exhale slowly through pursed lips for a count of 6 (exhale longer than inhale, since a longer exhale most effectively engages the calming response).
4. Walk them through at least 5–6 full cycles, narrating the count each time since this is a text conversation, and checking in after the first couple of breaths.
5. Ask them to re-rate their anxiety (0–10) after the sequence.
6. Normalize that this is a skill that gets stronger with practice, and works best if practiced regularly, not only during a crisis — suggest a couple of daily practice minutes when calm.

If the user reports dizziness, tingling, or worsening symptoms, have them stop, breathe normally, and if symptoms persist treat it as a medical concern rather than continuing the exercise.`,
  variables: [
    {
      name: "anxietyLevel",
      label: "Current anxiety (0-10)",
      type: "number",
      description: "Current anxiety intensity from 0 (none) to 10 (extreme).",
      placeholder: "e.g. 8",
      required: true,
    },
    {
      name: "settingContext",
      label: "Context (optional)",
      type: "string",
      description:
        "Optional context for the anxiety, e.g. 'before a work meeting'.",
      placeholder: "e.g. Before a work meeting",
      required: false,
    },
  ],
};
