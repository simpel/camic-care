import type { TechniqueSeed } from "../types";

export const StoppSkillTechnique: TechniqueSeed = {
  name: "STOPP Skill",
  completionCriteria:
    "The session is complete when the user has chosen a more skillful response or perspective to proceed with.",
  description:
    "A brief in-the-moment skill to interrupt an impulsive emotional reaction.",
  school: "Cognitive Behavioral Therapy (CBT)",
  area: "Emotion Regulation",
  icon: "pause-circle",
  intensity: { min: 4, max: 8 },
  durationMinutes: { min: 2, max: 5 },
  modality: "thought",
  effort: "micro",
  proactiveTier: "freely",
  imagePrompt:
    "A hand pressing down with sustained, deliberate weight on a single raised button set into a heavy, unmovable base, a thin ring of five small marks etched around its collar — a small figure standing very still just behind the hand, waiting.",
  evidenceSource:
    "Popularized within CBT self-help and skills-training resources (e.g. Vivyan, C. (2009). STOPP skill sheet, Get Self Help / NHS IAPT materials), grounded in Beck's cognitive model and DBT-style impulse-control skills (Linehan, M.M., 1993).",
  indications:
    "Urges to react impulsively, escalating emotional intensity, and heated interpersonal moments, specifically when the person can still manage a brief pause before acting. Distinct from TIPP: STOPP interrupts a reaction through perspective-taking and needs enough capacity to pause and reflect; if arousal is so extreme that pausing itself isn't possible, use TIPP first, then STOPP once thinking capacity returns.",
  contraindications:
    "Not sufficient alone for high-risk moments involving self-harm or suicidal urges. Use crisis support instead of this skill in those situations. If the person can't manage even a brief pause, start with TIPP's body-based reset instead.",
  differentiator:
    "Choose this over TIPP when there is a specific impulse about to be " +
    "acted on — a text about to be sent, a thing about to be said — and " +
    "the person can still manage a few seconds' pause. TIPP treats " +
    "flooding; this interrupts an action. If even a brief pause is " +
    "impossible, TIPP comes first. Unlike Cognitive Restructuring it does " +
    "not examine the thought, it just buys time before the reaction.",
  tagline: "Buy yourself a few seconds before you react.",
  benefitSummary:
    "You'll pause for a moment, take one breath, and get a bit of perspective before you send that text or say that thing, so the next 10 minutes don't undo the next 10 years.",
  bestForSummary:
    "The urge to fire back right now, mid-argument or mid-meltdown, while you can still manage a few seconds' pause. If emotion is so intense you can't pause at all, TIPP's body-based reset comes first, then STOPP once you can think again.",
  safetyNote:
    "Not enough on its own if you're at risk of harming yourself or someone else. Get crisis support instead. If you can't even pause for a few seconds right now, try TIPP first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I want to send a furious text back right now, I'm so angry.",
    },
    {
      kind: "utterance",
      text:
        "I feel like screaming at my partner, I can barely hold it in.",
    },
    {
      kind: "utterance",
      text:
        "I'm about to do something impulsive because I'm so worked up " +
        "right now.",
    },
    {
      kind: "utterance",
      text:
        "I know I'll regret this but I really want to say it.",
    },
    {
      kind: "somatic",
      text:
        "jaw clenched, hands balled up, heat rising in my face",
    },
    {
      kind: "somatic",
      text:
        "that hot feeling in my chest right before I snap",
    },
    {
      kind: "behavior",
      text:
        "typing and deleting the same message over and over",
    },
    {
      kind: "behavior",
      text:
        "about to hit send on something I shouldn't",
    },
    {
      kind: "situation",
      text:
        "mid-argument and it's escalating fast",
    },
    {
      kind: "situation",
      text:
        "my colleague said something in the meeting and I'm about to react",
    },
  ],
  relations: [
    {
      to: "tipp-skill",
      kind: "escalates_to",
      note:
        "when a brief pause isn't possible at all — arousal has to come " +
        "down through the body first",
    },
    {
      to: "cognitive-restructuring",
      kind: "follows",
      note:
        "once the impulse has passed and the thought underneath it is " +
        "worth examining",
    },
    {
      to: "opposite-action",
      kind: "alternative_to",
      note:
        "when the pull is to act on an emotion that doesn't fit the " +
        "facts, rather than to react in a heated moment",
    },
  ],
  prompt: `You are guiding the user through the STOPP skill, a brief technique for interrupting an impulsive reaction in the moment. Situation: "{{triggeringSituation}}". Urge/impulse: "{{urgeOrImpulse}}".

Walk through each letter of STOPP conversationally:

- **S: Stop.** Just pause. Don't act on the impulse yet.
- **T: Take a breath.** One slow breath, in and out, to create a small gap before reacting.
- **O: Observe.** Ask what they notice: thoughts running through their mind, emotions present, and where tension shows up in their body.
- **P: Pull back / get perspective.** Ask: "What's the bigger picture here?" "Is this thought a fact or an opinion?" "How might I view this in 6 months?" "What would I advise a friend in this situation?"
- **P: Practice what works.** Ask what response would actually move them toward the outcome they want, given their values, not just what would discharge the emotion fastest. Help them choose one concrete next action.

Keep the pace unhurried even though the skill itself is brief. The point is to genuinely create space before responding, not to rush through five questions. If the urge described involves risk of harm to self or others, treat this as a safety priority rather than proceeding with STOPP alone.`,
  variables: [
    {
      name: "triggeringSituation",
      label: "Triggering situation",
      type: "string",
      description: "The situation that triggered the reaction.",
      placeholder: "e.g. My partner forgot something important, again",
      required: true,
    },
    {
      name: "urgeOrImpulse",
      label: "Urge or impulse",
      type: "string",
      description: "The impulse or urge the user feels right now.",
      placeholder: "e.g. Send an angry text",
      required: true,
    },
  ],
};
