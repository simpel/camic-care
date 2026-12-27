import type { TechniqueSeed } from "../types";

export const AbcModelDisputingTechnique: TechniqueSeed = {
  name: "ABC Model & Disputing",
  completionCriteria:
    "The session is complete when the user has identified an effective new belief (E) and planned how they will practice it.",
  description:
    "Trace distress back to a rigid 'must' or 'should' belief and actively dispute it, rather than the situation itself.",
  school: "Rational Emotive Behavior Therapy (REBT)",
  area: "Anxiety",
  icon: "scale",
  intensity: { min: 2, max: 7 },
  durationMinutes: { min: 15, max: 25 },
  modality: "thought",
  effort: "structured",
  proactiveTier: "with_context",
  imagePrompt:
    "A small figure kneeling over a three-segment hinged rule laid out on the ground, unfolding it one joint at a time into a straight line, each segment a distinct thickness — the last segment folded back to interrogate the one before it.",
  evidenceSource:
    "Ellis, A. (1962). Reason and Emotion in Psychotherapy. Lyle Stuart. Ellis, A., & Dryden, W. (2007). The Practice of Rational Emotive Behavior Therapy (2nd ed.). Springer. David, D., Cotet, C., Matu, S., Mogoase, C., & Stefan, S. (2018). 50 years of rational-emotive and cognitive-behavioral therapy: A systematic review and meta-analysis. Journal of Clinical Psychology, 74(3), 304–318.",
  indications:
    "Distress that traces back to a rigid, absolutist demand ('must,' 'should,' 'have to') rather than a preference, e.g. 'I must not fail' or 'People should treat me fairly.' Distinct from Cognitive Restructuring, which weighs a specific thought against evidence: REBT's dispute targets the underlying rigid belief driving many different situational thoughts, not just one thought's accuracy. Best when the same absolutist theme keeps showing up across different situations.",
  contraindications:
    "Active psychosis or severe cognitive impairment that prevents examining one's own beliefs. The direct, sometimes confrontational disputing style can feel harsh if used before the person feels heard. Validate the distress first. Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "Choose this over Cognitive Restructuring when the distress traces to " +
    "a rigid, absolutist demand — 'must', 'should', 'have to' — that " +
    "keeps generating the same feeling across quite different situations. " +
    "Restructuring tests one thought's accuracy against evidence; this " +
    "disputes the underlying rule generating many thoughts. The disputing " +
    "style is direct and can feel harsh, so it needs the person to feel " +
    "heard first, which is why it isn't offered cold.",
  tagline: "Find the 'must' underneath the distress and question it.",
  benefitSummary:
    "You'll trace the distress back to a rigid demand hiding underneath it (a 'must' or 'should') and actively dispute whether that demand actually holds up, not just the one thought it produced.",
  bestForSummary:
    "A rigid, absolutist belief ('I must not fail,' 'they should treat me fairly') that keeps generating distress across different situations, not a single thought about one event (see Cognitive Restructuring for that).",
  safetyNote:
    "The direct disputing style can land harshly if used before you feel heard. This works best once the distress itself has been acknowledged. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I absolutely cannot fail at this, it would be unbearable.",
    },
    {
      kind: "utterance",
      text:
        "People should always be fair to me and it drives me crazy when " +
        "they're not.",
    },
    {
      kind: "utterance",
      text:
        "I have to be liked by everyone or something is wrong with me.",
    },
    {
      kind: "utterance",
      text:
        "It's the same thing every time, I just can't stand it when " +
        "things aren't done properly.",
    },
    {
      kind: "somatic",
      text:
        "instant flash of anger the moment something isn't fair",
    },
    {
      kind: "behavior",
      text:
        "redoing other people's work because it has to be right",
    },
    {
      kind: "behavior",
      text:
        "keep saying yes to things I resent because I can't be the one " +
        "who lets people down",
    },
    {
      kind: "situation",
      text:
        "different job, same feeling — I'm always the one who has to hold " +
        "it together",
    },
    {
      kind: "situation",
      text:
        "noticed I react the same way to my sister as to my boss",
    },
  ],
  relations: [
    {
      to: "cognitive-restructuring",
      kind: "alternative_to",
      note:
        "for one specific thought about one specific situation, tested " +
        "against evidence",
    },
    {
      to: "values-clarification",
      kind: "follows",
      note:
        "once the rigid rule is loosened and what they actually want in " +
        "its place is the open question",
    },
  ],
  prompt: `You are guiding the user through the REBT ABC Model: Activating event, Belief, Consequence, followed by Disputing the belief and arriving at a new Effect. Activating event: "{{activatingEvent}}". Emotional/behavioral consequence: "{{emotionalConsequence}}".

1. Lay out the A and C: the activating event "{{activatingEvent}}" and the consequence "{{emotionalConsequence}}" (the emotion or behavior that followed). Briefly validate that the consequence is real and understandable.
2. Introduce the core REBT insight: it's rarely the event (A) that directly causes the consequence (C); it's the Belief (B) about the event that sits in between. Ask what they were telling themselves had to be true, or must happen, in that moment.
3. Help them identify the specific rigid belief. Listen for absolutist language: "must," "should," "have to," "can't stand it," "awful," "I'm worthless if..." Name it explicitly once found.
4. Dispute the belief directly, using a few angles: "Where is the evidence this must be true?" "Is it actually awful, or just inconvenient/unpleasant?" "Does this belief help you get what you want, or work against you?" "What would a flexible preference sound like instead of a rigid demand?"
5. Collaboratively construct a new, flexible belief that keeps the underlying preference but drops the absolutist demand, e.g. "I'd strongly prefer not to fail, and it would be genuinely disappointing, but it wouldn't be unbearable and it doesn't make me worthless."
6. Ask how the new belief changes the emotional consequence, not necessarily to zero, but from something overwhelming to something manageable and proportionate.
7. Close by noting that disputing a long-held rigid belief takes repeated practice, especially under stress when old absolutist thinking tends to resurface.

If the belief work surfaces active suicidal ideation or self-harm risk, pause the disputing exercise and prioritize a direct safety check.`,
  variables: [
    {
      name: "activatingEvent",
      label: "Activating event",
      type: "string",
      description: "The situation or event that triggered the distress.",
      placeholder: "e.g. I made a mistake in front of my team",
      required: true,
    },
    {
      name: "emotionalConsequence",
      label: "Emotional/behavioral consequence",
      type: "string",
      description: "The emotion or behavior that resulted.",
      placeholder:
        "e.g. Intense shame and avoiding the team for the rest of the day",
      required: true,
    },
  ],
};
