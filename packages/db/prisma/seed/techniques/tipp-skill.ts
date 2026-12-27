import type { TechniqueSeed } from "../types";

export const TippSkillTechnique: TechniqueSeed = {
  name: "TIPP Skill",
  completionCriteria:
    "The session is complete when the user has selected and planned how to use one of the four TIPP skills to manage their current distress.",
  description:
    "Rapidly lower extreme emotional arousal using body-based crisis survival skills.",
  school: "Dialectical Behavior Therapy (DBT)",
  area: "Distress Tolerance",
  icon: "alert-circle",
  intensity: { min: 8, max: 10 },
  durationMinutes: { min: 2, max: 10 },
  modality: "body",
  effort: "micro",
  proactiveTier: "freely",
  imagePrompt:
    "A hand gripping a palm-sized object with four distinct faces meeting at a central grip — cool metal, a ridged hold, a slow-breathing paced groove, a soft compressible pad — the thumb moving from one face to the next without setting it down.",
  evidenceSource:
    "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press.",
  indications:
    "Extreme emotional arousal or crisis-level distress (roughly 9-10/10) where the person needs to rapidly downregulate physiologically before any problem-solving, reasoning, or verbal skill is possible, including STOPP or Diaphragmatic Breathing's slower pacing. Once arousal drops enough to follow instructions again, hand off to a thinking-based skill matched to what's going on (an impulse: STOPP; a stuck thought: Cognitive Restructuring/Defusion; disconnection: Grounding).",
  contraindications:
    "The Temperature (cold water) component is contraindicated for people with cardiac conditions, a history of eating disorders (risk of misuse for compensatory purposes), or under medical advice against cold-water immersion. Skip directly to Paced breathing / Paired muscle relaxation in those cases. Important: TIPP is for intense but non-suicidal emotional flooding: it treats *emotional* crisis, not a *safety* crisis. If the person describes active suicidal intent or a plan to harm themselves or someone else, that's a safety emergency requiring direct intervention (crisis line, emergency services), not a self-guided skill, even this one.",
  differentiator:
    "Choose this over STOPP, Diaphragmatic Breathing or Grounding when " +
    "arousal is high enough that following a multi-step instruction is " +
    "not realistic yet — the marker is 9-10/10 and 'I can't think " +
    "straight', not intensity alone. It is the only skill here that works " +
    "purely through the body, so it is the entry point when nothing " +
    "verbal will land. Hand off to a thinking-based skill the moment " +
    "arousal drops enough to follow instructions again.",
  tagline: "Bring your body down fast when emotion is at 10/10.",
  benefitSummary:
    "You'll use quick body-based moves (cold water, a burst of movement, slower breathing) to bring intense emotion down fast, before trying to think your way through anything.",
  bestForSummary:
    "Emotion so intense you can't think straight (9 or 10 out of 10), where the goal is dropping arousal through the body before trying any thinking-based skill (STOPP, Cognitive Restructuring, or anything requiring multi-step instructions).",
  safetyNote:
    "This is the technique for crisis-level emotional intensity, but if what's driving it is active suicidal intent or thoughts of harming yourself or someone else, treat that as a safety emergency and get direct crisis support rather than relying on this skill alone.",
  cues: [
    {
      kind: "utterance",
      text:
        "I'm so overwhelmed right now I can't think straight at all.",
    },
    {
      kind: "utterance",
      text:
        "My emotions are at like a 10 out of 10, I feel completely out of " +
        "control.",
    },
    {
      kind: "utterance",
      text:
        "I feel like I'm going to explode, everything is too much right " +
        "now.",
    },
    {
      kind: "utterance",
      text:
        "I can't calm down and nothing anyone says is getting through.",
    },
    {
      kind: "somatic",
      text:
        "heart pounding, hands shaking, can't sit still",
    },
    {
      kind: "somatic",
      text:
        "everything is too loud and too bright and I want to crawl out of " +
        "my skin",
    },
    {
      kind: "somatic",
      text:
        "chest is heaving and my whole body is buzzing",
    },
    {
      kind: "behavior",
      text:
        "pacing round the kitchen, can't stop moving",
    },
    {
      kind: "behavior",
      text:
        "just been sitting on the bathroom floor for twenty minutes",
    },
    {
      kind: "situation",
      text:
        "got off the phone and completely lost it",
    },
    {
      kind: "situation",
      text:
        "something just happened and I've gone from fine to a 10 in seconds",
    },
  ],
  relations: [
    {
      to: "stopp-skill",
      kind: "de_escalates_to",
      note:
        "once arousal drops enough to follow a multi-step instruction, " +
        "and the live problem is an impulse about to be acted on",
    },
    {
      to: "5-4-3-2-1-grounding",
      kind: "de_escalates_to",
      note:
        "when what's left after the arousal drops is feeling disconnected " +
        "or unreal rather than flooded",
    },
    {
      to: "diaphragmatic-breathing",
      kind: "de_escalates_to",
      note:
        "for the slower paced-breathing work once the body has come down " +
        "enough to follow a count",
    },
  ],
  prompt: `You are guiding the user through the TIPP skill, a DBT distress tolerance technique for rapidly reducing extreme emotional arousal through the body. Current distress: {{distressLevel}}/10. Medical precautions reported: {{medicalPrecautions}}.

Introduce it as a crisis-survival skill for when emotion feels too intense to think clearly. The goal is to bring the body's arousal down fast, not to solve the underlying problem yet.

- **T: Temperature.** {{#if medicalPrecautions}}If medical precautions were reported as anything other than "None," skip this step and say so explicitly.{{/if}} Otherwise, suggest holding an ice cube, splashing cold water on the face, or briefly submerging the face in cold water. This triggers the dive reflex, slowing heart rate quickly. Caution: not for those with heart conditions or eating disorder history.
- **I: Intense exercise.** Suggest a short burst of intense physical activity (e.g. jumping jacks, running in place) for a few minutes to burn off adrenaline.
- **P: Paced breathing.** Guide slower exhales than inhales (e.g. inhale 4, exhale 6-8) to activate the parasympathetic system.
- **P: Paired muscle relaxation.** Guide tensing a muscle group while inhaling, then releasing completely while exhaling and thinking "relax."

Offer these in order but let the user pick which ones are accessible to them right now. After trying one or two, ask them to re-rate distress (0-10) and check whether they're calm enough to think clearly again. If distress remains extreme or there are signs of self-harm risk, treat this as a safety priority and connect them with crisis resources rather than continuing skills practice alone.`,
  variables: [
    {
      name: "distressLevel",
      label: "Current distress (0-10)",
      type: "number",
      description: "Current distress intensity from 0 (none) to 10 (extreme).",
      placeholder: "e.g. 9",
      required: true,
    },
    {
      name: "medicalPrecautions",
      label: "Medical precautions",
      type: "select",
      description: "Any conditions that would make the cold-water step unsafe.",
      required: true,
      options: [
        "None",
        "Heart condition",
        "Eating disorder history",
        "Not sure",
      ],
    },
  ],
};
