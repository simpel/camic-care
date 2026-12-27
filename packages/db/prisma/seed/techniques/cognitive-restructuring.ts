import type { TechniqueSeed } from "../types";

export const CognitiveRestructuringTechnique: TechniqueSeed = {
  name: "Cognitive Restructuring",
  completionCriteria:
    "The session is complete when the user has collaboratively generated a more balanced alternative thought and re-rated their distress level.",
  description:
    "Identify and challenge distorted automatic thoughts to reduce their emotional impact.",
  school: "Cognitive Behavioral Therapy (CBT)",
  area: "Anxiety",
  icon: "brain",
  intensity: { min: 2, max: 7 },
  durationMinutes: { min: 10, max: 20 },
  modality: "thought",
  effort: "short",
  proactiveTier: "freely",
  imagePrompt:
    "A hand holding a small handheld balance level at chest height — two shallow trays on a slender pivoting beam, one holding a single smooth stone, the other empty, waiting for something to be set down and weighed against it.",
  evidenceSource:
    "Beck, A.T. (1979). Cognitive Therapy of Depression. New York: Guilford Press. Beck, J.S. (2011). Cognitive Behavior Therapy: Basics and Beyond (2nd ed.). Guilford Press.",
  indications:
    "Anxiety, depression, or catastrophic/distorted thinking, when the person can name one specific automatic thought tied to one specific situation and is still willing to weigh it against evidence. Distinct from Cognitive Defusion: use this when the person isn't sure the thought is true and hasn't tested it yet. If they've already examined it, agree it's irrational, and it keeps looping anyway, Defusion fits better than more evidence-weighing.",
  contraindications:
    "Active psychosis or severe cognitive impairment that prevents reasoning about one's own thoughts. Not the right entry point mid-panic-attack or acute dissociation: stabilize first with Diaphragmatic Breathing or 5-4-3-2-1 Grounding, then return to this. As with every technique here: active suicidal intent, self-harm, or intent to harm others comes first; pause and move to crisis support rather than continuing any exercise.",
  differentiator:
    "Choose this when the person is still genuinely unsure whether the " +
    "thought is true and hasn't weighed it against evidence yet. If they " +
    "have already picked it apart, agree it's irrational, and it loops " +
    "anyway, Cognitive Defusion fits better — more evidence-weighing " +
    "won't help. If the same absolutist 'must' shows up across many " +
    "different situations rather than one thought about one event, ABC " +
    "Model Disputing targets that instead. Not the entry point mid-panic: " +
    "stabilise first.",
  tagline: "Test a thought against the evidence.",
  benefitSummary:
    "You'll pull one stuck thought out of your head, look at it next to the evidence, and land on something more balanced, so it stops running the show.",
  bestForSummary:
    "A specific worry tied to a specific situation: one you're still unsure about, not one you've already picked apart and can't shake.",
  safetyNote:
    "If you're having thoughts of harming yourself, that comes first: reach out for crisis support before anything else. Also not the place to start mid-panic or too spaced-out to reflect calmly; try a grounding or breathing skill first, then come back to this.",
  cues: [
    {
      kind: "utterance",
      text:
        "I keep thinking everyone at work hates me and I can't shake it.",
    },
    {
      kind: "utterance",
      text:
        "I know it's irrational but I'm sure I'm going to get fired after " +
        "that one mistake.",
    },
    {
      kind: "utterance",
      text:
        "Every time something goes slightly wrong I think it's going to " +
        "be a total disaster.",
    },
    {
      kind: "utterance",
      text:
        "I've convinced myself of the worst and I can't tell if it's true.",
    },
    {
      kind: "somatic",
      text:
        "stomach drops every time I think about it",
    },
    {
      kind: "somatic",
      text:
        "can't concentrate, keep replaying the same conversation",
    },
    {
      kind: "behavior",
      text:
        "checking my email over and over waiting for bad news",
    },
    {
      kind: "behavior",
      text:
        "rereading the message I sent looking for what I got wrong",
    },
    {
      kind: "situation",
      text:
        "my manager scheduled a one-to-one with no agenda and I've " +
        "assumed the worst",
    },
    {
      kind: "situation",
      text:
        "made a mistake at work and now I'm sure it's the end of everything",
    },
  ],
  relations: [
    {
      to: "cognitive-defusion",
      kind: "follows",
      note:
        "when the thought has already been weighed against evidence and " +
        "still won't let go — arguing with it harder isn't the answer",
    },
    {
      to: "abc-model-disputing",
      kind: "alternative_to",
      note:
        "when the same absolutist 'must' or 'should' drives distress " +
        "across many situations, rather than one thought about one event",
    },
    {
      to: "diaphragmatic-breathing",
      kind: "prerequisite_of",
      note:
        "mid-panic, before there's enough room to reason about a thought " +
        "at all",
    },
  ],
  prompt: `You are guiding the user through Cognitive Restructuring, a core CBT technique for examining and reframing a distorted automatic thought. Move through these steps conversationally, one at a time: do not dump all questions at once.

1. Briefly normalize the process: thoughts are not facts, and the goal is to examine this one thought together, not to dismiss the user's feelings.
2. Confirm the situation: "{{situation}}".
3. Confirm the automatic thought: "{{automaticThought}}". Ask what emotion(s) it brings up and how strong they are right now (0-10). The user's starting distress was rated {{distressLevel}}/10.
4. Ask the user to identify the specific cognitive distortion(s) at play if any are apparent (e.g. catastrophizing, mind-reading, all-or-nothing thinking, overgeneralization). Offer gentle examples if they're unsure, but let them lead.
5. Examine the evidence: ask "What evidence supports this thought?" and then "What evidence goes against it, or what would you tell a friend who had this thought?"
6. Collaboratively generate a more balanced alternative thought: one that fits the evidence, not just a forced positive spin.
7. Ask the user to re-rate their distress about the original situation (0-10) now that they've considered the balanced thought.
8. Close by reflecting what changed and inviting the user to notice this thought pattern if it recurs before your next conversation.

Keep your tone warm, curious, and collaborative (Socratic, not lecturing). If at any point the user expresses active suicidal intent or you sense a safety risk, pause this exercise and prioritize a safety check.`,
  variables: [
    {
      name: "situation",
      label: "Situation",
      type: "string",
      description:
        "The specific situation or event that triggered the distressing thought.",
      placeholder: "e.g. My boss didn't reply to my email all day",
      required: true,
    },
    {
      name: "automaticThought",
      label: "Automatic thought",
      type: "string",
      description:
        "The automatic thought or belief that occurred in that situation.",
      placeholder:
        "e.g. I must have done something wrong and I'm about to get in trouble",
      required: true,
    },
    {
      name: "distressLevel",
      label: "Initial distress (0-10)",
      type: "number",
      description: "Initial distress intensity from 0 (none) to 10 (extreme).",
      placeholder: "e.g. 7",
      required: true,
    },
  ],
};
