import type { TechniqueSeed } from "../types";

export const RadicalAcceptanceTechnique: TechniqueSeed = {
  name: "Radical Acceptance",
  completionCriteria:
    "The session is complete when the user has identified a way to practice turning the mind toward acceptance of the painful fact.",
  description:
    "Fully accept a painful reality that cannot currently be changed, to stop suffering caused by fighting it.",
  school: "Dialectical Behavior Therapy (DBT)",
  area: "Distress Tolerance",
  icon: "shield",
  intensity: { min: 3, max: 8 },
  durationMinutes: { min: 10, max: 25 },
  modality: "values",
  effort: "short",
  proactiveTier: "with_context",
  imagePrompt:
    "A pair of hands turning over a single solid form cast in one continuous piece of stone, no seams, hinges, or moving parts anywhere on it — held and turned, exactly as it already is, nothing left to adjust.",
  evidenceSource:
    "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press. Linehan, M.M. (2014). DBT Skills Training Handouts and Worksheets (2nd ed.). Guilford Press.",
  indications:
    "A painful fact that has already happened or is currently true and cannot be changed right now (a diagnosis, a loss, a decision already made by someone else), where the person is stuck fighting reality itself rather than responding to it. Distinct from TIPP: TIPP lowers arousal so thinking becomes possible again; Radical Acceptance is the thinking-based skill for once that's true, used when the pain is about non-acceptance of a fact, not an in-the-moment physiological spike.",
  contraindications:
    "Not a tool for situations that can still be changed or where acceptance would mean tolerating abuse, danger, or an unsafe situation. Acceptance of a fact is not the same as approval or resignation to ongoing harm. Not the entry point mid-crisis-level arousal (use TIPP first). Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "Choose this only when the fact genuinely cannot be changed right now " +
    "— a loss, a diagnosis, someone else's decision — and the suffering " +
    "is coming as much from refusing it as from the fact. If the " +
    "situation can still be changed, or if acceptance would mean " +
    "tolerating harm or danger, this is the wrong tool and actively so. " +
    "Unlike Willingness it addresses a specific unchangeable reality " +
    "rather than a general struggle against internal experience. Needs " +
    "context to be offered safely.",
  tagline: "Stop fighting what's already true.",
  benefitSummary:
    "You'll practice accepting a painful fact as it is (not liking it, not approving of it, just no longer fighting it) because fighting reality adds a second layer of suffering on top of the pain itself.",
  bestForSummary:
    "A fact that's already true and can't be changed right now (a loss, a diagnosis, a decision someone else made), where the suffering is coming as much from refusing to accept it as from the fact itself.",
  safetyNote:
    "Not for situations that are still unsafe or changeable. Accepting a fact is not the same as tolerating ongoing harm. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I can't stop fighting the fact that this happened, I keep " +
        "wishing it were different.",
    },
    {
      kind: "utterance",
      text:
        "I know I can't change this but I'm still so angry that it's true.",
    },
    {
      kind: "utterance",
      text:
        "Every time I think about it I just can't accept that this is " +
        "really happening.",
    },
    {
      kind: "utterance",
      text:
        "It shouldn't have gone this way and I can't get past that.",
    },
    {
      kind: "somatic",
      text:
        "physically tense every time it crosses my mind, jaw locks",
    },
    {
      kind: "somatic",
      text:
        "exhausted from arguing with something that's already done",
    },
    {
      kind: "behavior",
      text:
        "still rereading old messages looking for a version where it went " +
        "differently",
    },
    {
      kind: "behavior",
      text:
        "haven't changed anything in the room since",
    },
    {
      kind: "situation",
      text:
        "the diagnosis is confirmed and I keep looking for a way round it",
    },
    {
      kind: "situation",
      text:
        "they've made their decision and I'm still building the case " +
        "against it",
    },
  ],
  relations: [
    {
      to: "willingness-acceptance",
      kind: "alternative_to",
      note:
        "when the struggle is with internal experience in general rather " +
        "than one specific unchangeable fact",
    },
    {
      to: "tipp-skill",
      kind: "escalates_to",
      note:
        "when arousal is at crisis level and reflection isn't possible yet",
    },
    {
      to: "committed-action",
      kind: "follows",
      note:
        "once the fact is accepted and the question becomes what to do now",
    },
  ],
  prompt: `You are guiding the user through Radical Acceptance, a DBT distress tolerance skill for fully accepting a painful reality that cannot currently be changed, to stop the added suffering that comes from fighting it. Painful fact: "{{painfulFact}}". Current willingness to accept it (0-10): {{willingnessLevel}}.

1. Distinguish acceptance from approval: accepting a fact is not the same as agreeing it's okay, wanting it, or giving up on changing what actually can be changed later. It means no longer wasting energy denying what's already true right now.
2. Name the fact plainly and neutrally together, without minimizing or catastrophizing it.
3. Explore what fighting the fact has been costing them (energy, time stuck in "why did this happen," relationships) versus what accepting it might free up.
4. Guide a brief turning-the-mind practice: ask them to notice the urge to reject the fact, and gently, repeatedly, choose to turn toward acceptance instead. This is a repeated choice, not a single decision that sticks permanently.
5. Invite a half-smile or willing posture (open hands, relaxed shoulders) as a small physical gesture of willingness rather than resistance, if that feels accessible.
6. Ask them to re-rate willingness to accept (0-10) and reflect on what, if anything, shifted.
7. Close by separating what they've just accepted from what remains within their control to change going forward. Acceptance clears the way for effective action; it doesn't replace it.

If the "fact" described is actually an ongoing unsafe or abusive situation, redirect: that calls for safety planning, not acceptance. If active suicidal intent or self-harm risk is present, pause and prioritize safety support.`,
  variables: [
    {
      name: "painfulFact",
      label: "Painful fact",
      type: "string",
      description: "The painful reality the user is struggling to accept.",
      placeholder: "e.g. My relationship ended and I can't undo that",
      required: true,
    },
    {
      name: "willingnessLevel",
      label: "Willingness to accept (0-10)",
      type: "number",
      description:
        "Current willingness to accept this fact, from 0 (fighting it completely) to 10 (fully willing).",
      placeholder: "e.g. 3",
      required: true,
    },
  ],
};
