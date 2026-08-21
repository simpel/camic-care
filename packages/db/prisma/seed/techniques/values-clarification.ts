import type { TechniqueSeed } from "../types";

export const ValuesClarificationTechnique: TechniqueSeed = {
  name: "Values Clarification",
  completionCriteria:
    "The session is complete when the user has clarified their core value in the chosen domain and articulated why it matters to them.",
  description:
    "Identify what genuinely matters across life domains, to guide action instead of relying on mood or motivation.",
  school: "Acceptance & Commitment Therapy (ACT)",
  area: "Depression",
  icon: "compass",
  intensity: { min: 1, max: 5 },
  durationMinutes: { min: 20, max: 40 },
  modality: "values",
  effort: "structured",
  proactiveTier: "with_context",
  requires: ["multi_step_focus"],
  imagePrompt:
    "A small figure holding out a small brass compass with no needle, only a fixed engraved star at true north and a rotating outer ring, turning the ring with one hand to line their own bearing up against the fixed star.",
  evidenceSource:
    "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press. Wilson, K.G., & Murrell, A.R. (2004). Values work in acceptance and commitment therapy. In Hayes et al. (Eds.), Mindfulness and Acceptance. Guilford Press.",
  indications:
    "A sense of drifting, low motivation, or being stuck in avoidance where the person can't articulate what they actually want their life to be about. Distinct from Behavioral Activation, which schedules a specific previously-valued activity; this goes one layer deeper, clarifying the values underneath before an activity is chosen. Also useful when someone confuses a value (an ongoing direction, e.g. 'being a present parent') with a goal (a finishable outcome, e.g. 'attend the school play').",
  contraindications:
    "Not a fit for an acute crisis moment or severe depressive shutdown where reflection itself feels impossible. Use Behavioral Activation's smallest first step or a grounding skill first. Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "Choose this when the person can't articulate what they want their " +
    "life to be about at all — a layer beneath Behavioral Activation, " +
    "which needs a nameable activity to schedule. Also the fit when " +
    "someone is conflating a value (an ongoing direction, 'being a " +
    "present parent') with a goal (a finishable outcome, 'attend the " +
    "school play'). Not a fit for acute crisis or severe shutdown where " +
    "reflection itself isn't possible; a smallest-first-step or grounding " +
    "comes first.",
  tagline: "Find the compass before picking the direction.",
  benefitSummary:
    "You'll sort out what actually matters to you across a few life domains (not goals to check off, but ongoing directions) so your next steps come from something real instead of obligation or autopilot.",
  bestForSummary:
    "A sense of drifting or doing things on autopilot, where you can't name what you actually want your life to be about, a layer deeper than picking one activity (see Behavioral Activation for that once values are clear).",
  safetyNote:
    "Not the place to start during acute crisis or a severe depressive shutdown where reflection feels impossible. Try a smaller, more concrete step first. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I don't even know what I want anymore, everything feels pointless.",
    },
    {
      kind: "utterance",
      text:
        "I'm going through the motions but I couldn't tell you what " +
        "actually matters to me.",
    },
    {
      kind: "utterance",
      text:
        "I keep doing things because I'm supposed to, not because they " +
        "mean anything to me.",
    },
    {
      kind: "utterance",
      text:
        "I've hit every goal I set and none of it feels like anything.",
    },
    {
      kind: "somatic",
      text:
        "flat, not sad exactly, just nothing",
    },
    {
      kind: "behavior",
      text:
        "saying yes to everything and resenting all of it",
    },
    {
      kind: "behavior",
      text:
        "scrolling for hours because I can't think of anything I'd rather " +
        "do",
    },
    {
      kind: "situation",
      text:
        "the kids have left and I don't know what the point of my week is " +
        "now",
    },
    {
      kind: "situation",
      text:
        "got the promotion and felt nothing at all",
    },
  ],
  relations: [
    {
      to: "committed-action",
      kind: "follows",
      note:
        "once a value is named and the question becomes what to actually " +
        "do about it",
    },
    {
      to: "behavioral-activation",
      kind: "alternative_to",
      note:
        "when there is already a concrete previously-enjoyed activity to " +
        "schedule",
    },
    {
      to: "miracle-question-scaling",
      kind: "alternative_to",
      note:
        "when a picture of the preferred future would unstick things " +
        "faster than naming values",
    },
  ],
  prompt: `You are guiding the user through Values Clarification, an ACT exercise for identifying what genuinely matters to the user as an ongoing direction, distinct from goals or moods. Life domain to focus on: {{lifeDomain}}. Current sense of connection to this domain: "{{currentDisconnect}}".

1. Explain the distinction clearly: a value is a direction you can always move toward (e.g. "being a curious learner"), not a destination you finish (a goal, e.g. "finish this course"). Values guide behavior even when motivation or mood is absent.
2. Explore {{lifeDomain}} together: ask what actually matters to them here, not what they think they *should* say. Use a prompt like "if this part of your life were exactly as you wanted, what would you be doing, and more importantly, how would you be showing up?"
3. Gently note their current disconnect: "{{currentDisconnect}}", without judgment, just as the gap between the value and current behavior.
4. Ask them to state the value in a few words, as a direction rather than an outcome (watch for goal-language sneaking in, e.g. "get promoted" vs. the underlying value "growing and contributing").
5. Ask for one small action this week that would move toward this value, however imperfectly. Emphasize that acting on a value doesn't require motivation or certainty, just willingness to take the step.
6. Close by distinguishing this small action (concrete, doable this week) from the value itself (an ongoing direction that never fully completes). The action serves the value; it doesn't exhaust it.

If the user describes pervasive hopelessness where no domain feels reachable, treat that as a signal to check in on safety and consider a smaller first step (Behavioral Activation) rather than pushing further into values work right now.`,
  variables: [
    {
      name: "lifeDomain",
      label: "Life domain",
      type: "select",
      description: "The life domain to explore values within.",
      required: true,
      options: [
        "Relationships",
        "Work / Career",
        "Health",
        "Personal Growth",
        "Leisure / Fun",
        "Family",
        "Community / Spirituality",
      ],
    },
    {
      name: "currentDisconnect",
      label: "Current sense of disconnect",
      type: "string",
      description:
        "A brief description of how the user currently feels disconnected from this domain.",
      placeholder:
        "e.g. I used to love painting but haven't touched a brush in months",
      required: true,
    },
  ],
};
