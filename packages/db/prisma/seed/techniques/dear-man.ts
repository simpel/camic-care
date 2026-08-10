import type { TechniqueSeed } from "../types";

export const DearManTechnique: TechniqueSeed = {
  name: "DEAR MAN",
  completionCriteria:
    "The session is complete when the user has drafted a full DEAR MAN script they feel confident practicing in their actual situation.",
  description:
    "A structured script for asking for what you need or saying no, while keeping the relationship and your self-respect intact.",
  school: "Dialectical Behavior Therapy (DBT)",
  area: "Interpersonal Effectiveness",
  icon: "message-circle",
  usageCount: 48,
  imagePrompt:
    "A hand holding a small flip-card index on a single ring, six stiff cards each cut a slightly different length so the next one always peeks out — one card folded back at a time, fixed order, script rather than improvisation.",
  evidenceSource:
    "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press.",
  indications:
    "A specific, upcoming or recent interpersonal situation where the person needs to make a request or set a boundary and is at risk of either not saying anything or saying it in a way that damages the relationship or their self-respect. Fits when there's a concrete ask, not a vague relational complaint — distinct from STOPP, which interrupts an impulsive reaction rather than structuring a deliberate request.",
  contraindications:
    "Not designed for situations involving abuse or danger, where asserting a request directly may not be safe — prioritize a safety plan instead. Not the tool for a still-escalating emotional flashpoint; use STOPP or TIPP first to reach a state where a structured conversation is possible.",
  triggerExamples: [
    "I need to ask my boss for time off but I'm scared to bring it up.",
    "I want to tell my friend they hurt me without starting a huge fight.",
    "I keep saying yes when I want to say no and I don't know how to change that.",
  ],
  tagline: "Ask clearly, keep the relationship intact.",
  benefitSummary:
    "You'll build a short script for the actual conversation — what to say, in what order — so you can ask for what you need or say no without either staying silent or torching the relationship.",
  bestForSummary:
    "A specific request or boundary you need to raise with someone — a concrete ask, not a general relationship complaint — where you're worried about either avoiding it entirely or handling it badly.",
  safetyNote:
    "Not a fit for abusive or unsafe relationships, where directly asserting a request may not be safe — that calls for a safety plan, not a script. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through DEAR MAN, a DBT interpersonal effectiveness skill for making an effective request or refusal. Situation: "{{interpersonalSituation}}". Goal: "{{desiredOutcome}}".

Walk through each letter conversationally, helping them draft their own wording rather than writing it for them wholesale:

- **D — Describe.** Help them state the facts of the situation objectively, without judgment or interpretation of the other person's motives.
- **E — Express.** Help them state how they feel about it using "I" statements, not accusations.
- **A — Assert.** Help them ask clearly for what they want or say no clearly — not hint at it, not over-explain or apologize excessively.
- **R — Reinforce.** Help them briefly explain the benefit to the other person (or the relationship) of agreeing, to increase the odds of a yes.
- Then note the supporting attitude, as needed for this situation:
  - **M — Mindful.** Stay focused on the one goal, not old grievances that might get dragged in.
  - **A — Appear confident.** Steady eye contact and tone, even if they don't feel confident internally.
  - **N — Negotiate.** Be willing to offer or accept a middle ground if the first ask isn't fully met.

After drafting, ask them to say the script out loud once or read it back, and troubleshoot one likely obstacle (e.g. the other person getting defensive). Close by confirming when and how they'll actually have this conversation.

If the relationship described involves danger or abuse, do not proceed with a direct-assertion script — recommend safety planning or a licensed clinician instead. Active suicidal intent or self-harm risk always takes priority.`,
  variables: [
    {
      name: "interpersonalSituation",
      label: "Situation",
      type: "string",
      description:
        "The interpersonal situation requiring a request or boundary.",
      placeholder: "e.g. Asking my boss for time off next month",
      required: true,
    },
    {
      name: "desiredOutcome",
      label: "Desired outcome",
      type: "string",
      description:
        "What the user wants to happen as a result of this conversation.",
      placeholder: "e.g. Get Friday approved as a day off",
      required: true,
    },
  ],
};
