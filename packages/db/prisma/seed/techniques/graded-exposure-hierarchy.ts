import type { TechniqueSeed } from "../types";

export const GradedExposureHierarchyTechnique: TechniqueSeed = {
  name: "Graded Exposure Hierarchy",
  completionCriteria:
    "The session is complete when the user has built a ladder of 5-8 smaller steps and agreed on the first, smallest step to attempt this week.",
  description:
    "Face a feared situation gradually, in manageable steps, to reduce avoidance and fear.",
  school: "Cognitive Behavioral Therapy (CBT)",
  area: "Anxiety",
  icon: "ladder",
  intensity: { min: 2, max: 6 },
  durationMinutes: { min: 20, max: 40 },
  modality: "behavior",
  effort: "structured",
  proactiveTier: "with_context",
  requires: ["multi_step_focus"],
  imagePrompt:
    "A small figure standing on a low step of a short stepped ramp cast as one solid object, each step a slightly different height rising toward a marked top rung, one hand resting on a sliding marker ready to move it up one notch.",
  evidenceSource:
    "Wolpe, J. (1958). Psychotherapy by Reciprocal Inhibition. Stanford University Press. Foa, E.B., & Kozak, M.J. (1986). Emotional processing of fear: Exposure to corrective information. Psychological Bulletin, 99(1), 20–35. Craske, M.G. et al. (2014). Maximizing exposure therapy: An inhibitory learning approach. Behaviour Research and Therapy, 58, 10–23.",
  indications:
    "Specific phobias, panic disorder, social anxiety, OCD, and long-standing avoidance of a feared-but-safe stimulus or situation. Targets an avoidance pattern built up over time through a structured multi-step plan. This is distinct from Diaphragmatic Breathing (a physiological panic spike in the moment) or Cognitive Restructuring (a single thought, not a pattern of avoided situations).",
  contraindications:
    "Situations posing genuine physical danger, or unstabilized PTSD with severe dissociation (stabilize with grounding first). Never expose someone to something that is actually unsafe. Active suicidal intent or self-harm risk takes priority over any exercise.",
  differentiator:
    "Choose this for an avoidance pattern built up over weeks or months, " +
    "addressed with a structured multi-step plan — not a panic spike " +
    "happening today (Diaphragmatic Breathing) and not one thought " +
    "(Cognitive Restructuring). Against ERP: this targets the avoided " +
    "situation itself, whereas ERP targets the compulsion performed after " +
    "a trigger. Needs the specific avoided situation established first, " +
    "and must never be pointed at something genuinely unsafe.",
  tagline: "Face the fear one small step at a time.",
  benefitSummary:
    "You'll build a ladder of small, doable steps toward the thing you've been avoiding: starting with a step so easy this week that it barely feels scary.",
  bestForSummary:
    "A specific place, situation, or activity you keep avoiding over weeks or months, even though you know it's not actually dangerous: a multi-step plan, not a same-day fix for a panic spike (see Diaphragmatic Breathing for that).",
  safetyNote:
    "Not a fit for anything genuinely dangerous, or for unstabilized trauma with severe dissociation. Ground first, and work with a clinician on high-severity presentations.",
  cues: [
    {
      kind: "utterance",
      text:
        "I've been avoiding driving on the highway for months now.",
    },
    {
      kind: "utterance",
      text:
        "I can't bring myself to go to social events, I always find an " +
        "excuse not to.",
    },
    {
      kind: "utterance",
      text:
        "I'm terrified of elevators and I take the stairs even at work no " +
        "matter how many floors.",
    },
    {
      kind: "utterance",
      text:
        "My world has got smaller and smaller and I want to start pushing " +
        "back.",
    },
    {
      kind: "somatic",
      text:
        "panic starts the moment I even picture doing it",
    },
    {
      kind: "behavior",
      text:
        "taken the long route to work every day for a year to avoid the " +
        "bridge",
    },
    {
      kind: "behavior",
      text:
        "turned down three invitations this month with made-up excuses",
    },
    {
      kind: "behavior",
      text:
        "haven't been on a train since the incident",
    },
    {
      kind: "situation",
      text:
        "there's a wedding in two months and I need to be able to fly by " +
        "then",
    },
    {
      kind: "situation",
      text:
        "it started with one bad experience and now I avoid anything like " +
        "it",
    },
  ],
  relations: [
    {
      to: "exposure-and-response-prevention",
      kind: "alternative_to",
      note:
        "when there's a ritual performed after the trigger, not just " +
        "avoidance of the situation",
    },
    {
      to: "diaphragmatic-breathing",
      kind: "prerequisite_of",
      note:
        "for managing arousal during a step, and for a panic spike today " +
        "rather than a plan",
    },
    {
      to: "5-4-3-2-1-grounding",
      kind: "prerequisite_of",
      note:
        "when there's unstabilised trauma with dissociation — ground " +
        "before any exposure work",
    },
  ],
  prompt: `You are guiding the user through building a Graded Exposure Hierarchy, a CBT technique for anxiety that reduces fear through structured, gradual contact with an avoided situation, never by flooding them all at once.

1. Confirm the feared situation: "{{fearedSituation}}" and how they currently avoid it: "{{currentAvoidance}}".
2. Explain the rationale briefly: avoidance keeps fear alive by preventing the person from learning the feared outcome usually doesn't happen (or is manageable). This is inhibitory learning, not just "toughing it out."
3. Confirm their current fear rating for this specific item is {{subjectiveDistressUnits}}/100 (SUDS scale).
4. Collaboratively break the feared situation into 5-8 smaller steps, ordered from least to most anxiety-provoking, each with its own estimated SUDS rating. The bottom step should be doable this week.
5. Agree on the first, smallest step to attempt. Ask the user to stay in the situation (or repeat the exposure) until their anxiety noticeably drops on its own, rather than escaping at the peak. Escaping at peak fear reinforces avoidance.
6. Ask them to notice what they actually learned afterward (e.g. "what happened vs. what I feared would happen"), not just whether fear went down.
7. Only move to the next step once the current one feels manageable, typically after repeated practice.
8. Close by scheduling when they'll attempt the first step and how they'll record the outcome.

If the described situation involves real danger, self-harm, or content suggesting a trauma history that hasn't been stabilized, do not proceed with exposure. Recommend working with a licensed clinician instead.`,
  variables: [
    {
      name: "fearedSituation",
      label: "Feared situation",
      type: "string",
      description: "The specific situation the user fears or avoids.",
      placeholder: "e.g. Driving on the highway",
      required: true,
    },
    {
      name: "currentAvoidance",
      label: "Current avoidance pattern",
      type: "string",
      description: "How the user currently avoids or escapes this situation.",
      placeholder:
        "e.g. I always take back roads, even if it takes an extra hour",
      required: true,
    },
    {
      name: "subjectiveDistressUnits",
      label: "Fear rating (0-100 SUDS)",
      type: "number",
      description:
        "Current subjective units of distress (SUDS) for this situation, 0-100.",
      placeholder: "e.g. 80",
      required: true,
    },
  ],
};
