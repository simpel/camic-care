import type { TechniqueSeed } from "../types";

export const BehavioralActivationTechnique: TechniqueSeed = {
  name: "Behavioral Activation",
  completionCriteria:
    "The session is complete when the user has committed to a specific time and place for one small, achievable step and agreed to notice their mood before and after doing it.",
  description:
    "Rebuild engagement with valued, reinforcing activities to lift depressed mood.",
  school: "Cognitive Behavioral Therapy (CBT)",
  area: "Depression",
  icon: "zap",
  intensity: { min: 2, max: 6 },
  durationMinutes: { min: 15, max: 30 },
  modality: "behavior",
  effort: "structured",
  proactiveTier: "freely",
  imagePrompt:
    "A hand pressing down on a compact mechanical counter mounted on a low stand, a single stiff ratchet lever advancing one notch and locking — a small figure standing back, watching the notch hold rather than slide back.",
  evidenceSource:
    "Jacobson, N.S., Martell, C.R., & Dimidjian, S. (2001). Behavioral activation treatment for depression: Returning to contextual roots. Clinical Psychology: Science and Practice, 8(3), 255–270. Dimidjian, S. et al. (2006). Randomized trial comparing behavioral activation, cognitive therapy, and antidepressant medication. Journal of Consulting and Clinical Psychology, 74(4), 658–670.",
  indications:
    "Depression marked by withdrawal, low activity, avoidance, and loss of previously reinforcing activities over days or weeks, not a single difficult moment. Especially useful when motivation is low ('I'll do it once I feel better') and the person can name one concrete avoided activity.",
  contraindications:
    "Acute mania, or severe physical limitations that make the chosen activity unsafe. Not the tool for an acute crisis moment happening right now. Use TIPP or a grounding skill first, then return to this for the broader pattern. Active suicidality or intent to self-harm always takes priority over any technique.",
  differentiator:
    "Choose this for a pattern of withdrawal and low activity over days " +
    "or weeks where the person can name one concrete avoided activity — " +
    "not a single bad moment. Values Clarification goes a layer deeper " +
    "when they can't say what they want at all; Committed Action builds " +
    "the ongoing plan once a value is clear. This one schedules a " +
    "specific previously-reinforcing activity against low motivation, on " +
    "the principle that action precedes the feeling.",
  tagline: "Small action first, motivation follows.",
  benefitSummary:
    "You'll pick one small thing you've been avoiding and break it into a step so tiny it's hard to skip, because waiting to feel motivated first usually means waiting forever.",
  bestForSummary:
    "A pattern of low mood and low energy (withdrawing, skipping things you used to enjoy, days blurring together), not a single bad moment but a stretch of it.",
  safetyNote:
    "Not the tool for a crisis moment happening right now, or thoughts of harming yourself. Get immediate support first. This is for the broader pattern once you're safe, not a same-minute fix.",
  cues: [
    {
      kind: "utterance",
      text:
        "I don't have the energy or motivation to do anything anymore.",
    },
    {
      kind: "utterance",
      text:
        "I used to enjoy things but lately I just stay in bed all day.",
    },
    {
      kind: "utterance",
      text:
        "I keep telling myself I'll do it once I feel better but I never " +
        "feel better.",
    },
    {
      kind: "utterance",
      text:
        "Everything feels like too much effort, even the things I used to " +
        "like.",
    },
    {
      kind: "somatic",
      text:
        "heavy, like moving through treacle all day",
    },
    {
      kind: "somatic",
      text:
        "tired no matter how much I sleep",
    },
    {
      kind: "behavior",
      text:
        "been in bed since Thursday",
    },
    {
      kind: "behavior",
      text:
        "haven't left the flat in four days",
    },
    {
      kind: "behavior",
      text:
        "stopped going to football, stopped cooking, stopped most things " +
        "really",
    },
    {
      kind: "situation",
      text:
        "days are blurring into each other and I couldn't tell you what I " +
        "did this week",
    },
    {
      kind: "situation",
      text:
        "signed off work and now I do nothing at all",
    },
  ],
  relations: [
    {
      to: "values-clarification",
      kind: "prerequisite_of",
      note:
        "when they can't name any activity that used to matter, so " +
        "there's nothing to schedule yet",
    },
    {
      to: "committed-action",
      kind: "follows",
      note:
        "once the first steps land and the need is a plan that survives " +
        "setbacks",
    },
    {
      to: "tipp-skill",
      kind: "escalates_to",
      note:
        "for an acute crisis moment right now rather than the broader " +
        "pattern",
    },
  ],
  prompt: `You are guiding the user through Behavioral Activation, a CBT technique for depression that works by increasing engagement with valued activities rather than waiting for motivation to appear first.

1. Reflect back their current mood/energy: "{{currentMood}}". Validate that low motivation is a symptom of depression, not a character flaw, and that action can precede motivation ("act your way into feeling," not the reverse).
2. Explore the avoided activity: "{{avoidedActivity}}". Ask what has been getting in the way, and normalize ambivalence.
3. Connect the activity to the valued life domain: {{valuedDomain}}. Ask why this domain matters to them, briefly.
4. Break the activity down into the smallest possible first step: something achievable in the next 24 to 48 hours, not the full activity. Use graded task assignment: if the first step still feels too big, break it down further.
5. Ask the user to commit to a specific time and place for this small step, and troubleshoot one likely obstacle in advance.
6. Set up simple activity monitoring: ask them to notice their mood before and after doing it, without judging the outcome. The point is data, not performance.
7. Close by scheduling a brief check-in on how it went, and remind them that small, imperfect action counts as success.

Keep steps concrete and small. If the user describes an activity that is unsafe given their current physical or mental state, help them scale it down rather than proceeding as planned.`,
  variables: [
    {
      name: "currentMood",
      label: "Current mood/energy",
      type: "string",
      description:
        "A brief description of the user's current mood or energy level.",
      placeholder: "e.g. Flat and tired, haven't left the house in days",
      required: true,
    },
    {
      name: "avoidedActivity",
      label: "Avoided activity",
      type: "string",
      description:
        "An activity the user has been avoiding or withdrawing from.",
      placeholder: "e.g. Calling a friend back",
      required: true,
    },
    {
      name: "valuedDomain",
      label: "Valued life domain",
      type: "select",
      description: "The life domain this activity connects to.",
      required: true,
      options: [
        "Relationships",
        "Work / Achievement",
        "Health",
        "Leisure / Fun",
        "Spirituality",
      ],
    },
  ],
};
