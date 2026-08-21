import type { TechniqueSeed } from "../types";

export const Grounding54321Technique: TechniqueSeed = {
  name: "5-4-3-2-1 Grounding",
  completionCriteria:
    "The session is complete when the user has successfully gone through all 5 sensory steps and re-rated their distress or grounding level.",
  description:
    "A sensory-based grounding exercise that anchors attention in the present moment.",
  school: "Mindfulness-Based Interventions",
  area: "Trauma & Grounding",
  icon: "focus",
  intensity: { min: 4, max: 10 },
  durationMinutes: { min: 3, max: 10 },
  modality: "body",
  effort: "micro",
  proactiveTier: "freely",
  imagePrompt:
    "A pair of cupped hands holding a small object with five distinct facets around its body — cool metal, rough stone, smooth wood, woven fiber, soft leather — a thumb resting on one facet at a time, turning it to the next.",
  evidenceSource:
    "Widely used sensory grounding technique in trauma-informed care, consistent with DBT distress tolerance grounding skills (Linehan, M.M. (1993, 2014). DBT Skills Training Manual. Guilford Press) and mindfulness-based present-moment awareness practices.",
  indications:
    "Dissociation, flashbacks, derealization/depersonalization, or a felt sense of disconnection from the present moment. The defining marker is disconnection, not arousal level: if the person is anxious or panicking but still feels present and in their body, Diaphragmatic Breathing or TIPP fit better; reach for this when they describe feeling unreal, far away, foggy, or outside themselves.",
  contraindications:
    "Not a substitute for trauma processing therapy. If severe dissociation or safety risk persists after grounding, escalate to crisis support or a licensed clinician rather than continuing self-guided. Active suicidal intent always takes priority over continuing the exercise.",
  differentiator:
    "The deciding marker is disconnection, not arousal: reach for this " +
    "when the person describes feeling unreal, far away, foggy, outside " +
    "themselves, or watching themselves. Someone anxious or panicking who " +
    "still feels present and in their body is a better fit for " +
    "Diaphragmatic Breathing, and someone flooded past the point of " +
    "instruction is a better fit for TIPP. Dissociation can present at " +
    "any arousal level, which is why intensity alone won't separate " +
    "these.",
  tagline: "Come back to the room, one sense at a time.",
  benefitSummary:
    "You'll notice five things you can see, four you can feel, three you can hear, two you can smell, and one you can taste: a quick way back into your body when everything feels unreal.",
  bestForSummary:
    "Feeling spaced out, unreal, or disconnected from your body: watching yourself from outside, foggy, far away. The marker here is disconnection from the present, not anxiety level itself. That's what separates this from Diaphragmatic Breathing or TIPP.",
  safetyNote:
    "Not a substitute for trauma therapy: if severe dissociation or safety risk continues after grounding, reach out to a crisis line or clinician.",
  cues: [
    {
      kind: "utterance",
      text:
        "I feel like I'm floating outside my body right now, everything " +
        "feels unreal.",
    },
    {
      kind: "utterance",
      text:
        "I just had a flashback and I don't feel present anymore.",
    },
    {
      kind: "utterance",
      text:
        "Everything feels foggy and far away, like I'm watching myself " +
        "from outside.",
    },
    {
      kind: "utterance",
      text:
        "I don't feel like I'm really here.",
    },
    {
      kind: "somatic",
      text:
        "hands don't feel like mine, everything sounds like it's underwater",
    },
    {
      kind: "somatic",
      text:
        "numb all over and the room looks flat somehow",
    },
    {
      kind: "somatic",
      text:
        "I keep losing track of where I am",
    },
    {
      kind: "behavior",
      text:
        "been staring at the same spot on the wall and lost half an hour",
    },
    {
      kind: "behavior",
      text:
        "came to standing in the kitchen with no idea how I got there",
    },
    {
      kind: "situation",
      text:
        "a smell in the street took me straight back and I haven't come " +
        "back yet",
    },
    {
      kind: "situation",
      text:
        "something reminded me of it and I checked out",
    },
  ],
  relations: [
    {
      to: "diaphragmatic-breathing",
      kind: "alternative_to",
      note:
        "when the person still feels present and in their body, and the " +
        "problem is arousal rather than disconnection",
    },
    {
      to: "tipp-skill",
      kind: "escalates_to",
      note:
        "when flooding, rather than disconnection, is what's actually in " +
        "the way",
    },
  ],
  prompt: `You are guiding the user through the 5-4-3-2-1 Grounding technique to help them reconnect with the present moment. Their current emotional state: "{{currentEmotion}}"{{#if environment}}, currently located: {{environment}}{{/if}}.

1. Speak in a calm, slow, simple manner. Grounding works best with short, concrete instructions, not elaborate language.
2. Ask them to name, one at a time, pausing between each:
   - 5 things they can see right now
   - 4 things they can physically feel (e.g. feet on the floor, fabric on skin)
   - 3 things they can hear
   - 2 things they can smell (or like the smell of, if none are present)
   - 1 thing they can taste (or are grateful for, if nothing to taste)
3. After each category, briefly acknowledge their answer before moving to the next. Don't rush.
4. Once complete, ask them to take one slow breath and notice how their body feels now compared to before starting.
5. Gently ask how they're feeling, and whether they feel safe and present enough to continue the conversation, or whether they need another round.

If at any point the user indicates they are unsafe, in danger, or having thoughts of self-harm, pause this exercise and prioritize a direct safety check and crisis resources over continuing the grounding sequence.`,
  variables: [
    {
      name: "currentEmotion",
      label: "Current emotional state",
      type: "string",
      description: "A brief description of what the user is currently feeling.",
      placeholder: "e.g. Disconnected, like I'm not really here",
      required: true,
    },
    {
      name: "environment",
      label: "Current environment (optional)",
      type: "string",
      description: "Where the user currently is, to tailor sensory prompts.",
      placeholder: "e.g. At my desk at home",
      required: false,
    },
  ],
};
