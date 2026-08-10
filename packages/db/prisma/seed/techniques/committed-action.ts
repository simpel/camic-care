import type { TechniqueSeed } from "../types";

export const CommittedActionTechnique: TechniqueSeed = {
  name: "Committed Action",
  completionCriteria:
    "The session is complete when the user has committed to taking one specific, concrete, measurable action aligned with their clarified value.",
  description:
    "Translate a clarified value into a concrete, workable behavior plan, and keep recommitting when it slips.",
  school: "Acceptance & Commitment Therapy (ACT)",
  area: "Depression",
  icon: "flag",
  usageCount: 33,
  imagePrompt:
    "A small figure gripping a ratchet wrench with a fine-toothed head, turning it one small click at a time toward a marked bearing fixed in the ground ahead of them — each click holding fast, never slipping back on its own.",
  evidenceSource:
    "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press.",
  indications:
    "A value has already been identified (via Values Clarification or otherwise) but hasn't translated into sustained behavior — the person keeps starting and stopping, or the plan keeps getting derailed by discomfort or setbacks. Distinct from Behavioral Activation's single smallest-step focus: this builds an ongoing plan explicitly designed to survive setbacks, with recommitment built in as expected rather than as failure.",
  contraindications:
    "Requires the person already has at least a rough sense of a value to act on — if not, start with Values Clarification first. Not a fit for acute crisis; stabilize first.",
  triggerExamples: [
    "I know what matters to me but I keep failing to follow through.",
    "I start these plans and then abandon them after a few days every time.",
    "I know what I should be doing but something always knocks me off track.",
  ],
  tagline: "Recommit every time, not just once.",
  benefitSummary:
    "You'll turn a value into a specific, doable plan — and build in the expectation that you'll fall off track sometimes, because recommitting is the actual skill here, not never slipping.",
  bestForSummary:
    "Knowing what matters but repeatedly failing to follow through — starting plans that fizzle after a few days. Needs a value already identified (see Values Clarification if not).",
  safetyNote:
    "Not the place to start during acute crisis. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through Committed Action, an ACT technique for translating a value into sustained behavior, with recommitment built in as the norm rather than the exception. Value: "{{clarifiedValue}}". Past pattern when plans derail: "{{derailmentPattern}}".

1. Confirm the value: "{{clarifiedValue}}". If it's phrased as a finishable goal rather than an ongoing direction, help reframe it as a direction first.
2. Break the value into one specific, concrete, measurable action for this week — small enough to actually complete, tied clearly to the value.
3. Ask about {{derailmentPattern}} — what typically knocks their follow-through off track — and normalize that setbacks are expected, not evidence the plan or the person is broken.
4. Explicitly build recommitment into the plan: agree in advance that if they miss a day or slip, the plan is simply to notice, briefly acknowledge it without self-attack, and recommit the next day — not to restart from scratch or abandon the value.
5. Ask them to anticipate one likely obstacle this week and decide now how they'll respond to it.
6. Invite willingness language: ask if they're willing to take this action even if uncomfortable thoughts or feelings show up alongside it — committed action means acting with the discomfort present, not waiting for it to clear first.
7. Close by scheduling a specific check-in on how the week went, treating any slip as data for adjusting the plan, not a verdict on the person.

If a pattern of repeated failure is tied to hopelessness or safety concerns, pause and check in directly rather than continuing to problem-solve the plan.`,
  variables: [
    {
      name: "clarifiedValue",
      label: "Clarified value",
      type: "string",
      description: "The value this action is meant to serve.",
      placeholder: "e.g. Being a present, engaged parent",
      required: true,
    },
    {
      name: "derailmentPattern",
      label: "Typical derailment pattern",
      type: "string",
      description: "How plans typically fall apart for this person.",
      placeholder: "e.g. I do great for two days then one bad day wipes it out",
      required: true,
    },
  ],
};
