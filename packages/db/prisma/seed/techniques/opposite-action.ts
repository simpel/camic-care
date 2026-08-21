import type { TechniqueSeed } from "../types";

export const OppositeActionTechnique: TechniqueSeed = {
  name: "Opposite Action",
  completionCriteria:
    "The session is complete when the user has identified the emotion's action urge, determined it is unjustified or ineffective, and planned the exact opposite action.",
  description:
    "Deliberately act opposite to an emotion's urge when the emotion doesn't fit the facts or acting on it won't help.",
  school: "Dialectical Behavior Therapy (DBT)",
  area: "Emotion Regulation",
  icon: "refresh-cw",
  intensity: { min: 3, max: 7 },
  durationMinutes: { min: 10, max: 20 },
  modality: "behavior",
  effort: "short",
  proactiveTier: "with_context",
  imagePrompt:
    "A small figure braced with both hands against a stiff two-position lever set into a low base, pushing it firmly away from the worn groove where it usually rests, holding it at the opposite end against its own spring-back.",
  evidenceSource:
    "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press. Barlow, D.H. et al. (2011). Unified Protocol for Transdiagnostic Treatment of Emotional Disorders. Oxford University Press (opposite-action principle also central to this related approach).",
  indications:
    "An emotion whose intensity or action urge doesn't fit the actual facts of the situation, or fits the facts but acting on it would make things worse (e.g. avoiding everything when anxious about a manageable risk, isolating when sad about a fixable loneliness, snapping when angry over a small slight). Distinct from Cognitive Defusion or Cognitive Restructuring: this doesn't examine whether the thought is true, it works directly on the behavioral urge the emotion produces.",
  contraindications:
    "Not appropriate when the emotion does fit the facts and acting on it is the effective response (e.g. fear of a genuinely dangerous situation should prompt escape, not opposite action). Not a substitute for processing valid grief or anger. Use only when the urge itself is the problem. Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "Choose this when the problem is the action urge itself rather than " +
    "the thought behind it — avoiding something manageable, isolating " +
    "over something fixable, lashing out over something small. " +
    "Restructuring and Defusion work on thoughts; this works directly on " +
    "behaviour. Crucially it is wrong when the emotion does fit the facts " +
    "and acting on it is the effective response, so it needs enough " +
    "context to tell those apart, which is why it isn't offered cold.",
  tagline: "When the urge won't help, do the opposite.",
  benefitSummary:
    "You'll name the emotion, check whether its urge actually fits the situation, and if it doesn't, deliberately act the opposite way, because acting out an unhelpful urge tends to feed the emotion rather than resolve it.",
  bestForSummary:
    "An urge that doesn't match the facts, or would make things worse if followed: avoiding something manageable, isolating over a fixable problem, lashing out over something small.",
  safetyNote:
    "Not the right move when the emotion does fit real danger: that calls for acting on it, not against it. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I want to cancel and hide from everyone again because I feel " +
        "anxious.",
    },
    {
      kind: "utterance",
      text:
        "I feel so ashamed I just want to avoid everyone who saw what " +
        "happened.",
    },
    {
      kind: "utterance",
      text:
        "I'm so angry I want to cut this person off completely, even " +
        "though it's a small thing.",
    },
    {
      kind: "utterance",
      text:
        "I know avoiding it makes it worse and I still don't want to go.",
    },
    {
      kind: "somatic",
      text:
        "dread in my chest every time I think about going",
    },
    {
      kind: "behavior",
      text:
        "cancelled on them for the third time",
    },
    {
      kind: "behavior",
      text:
        "haven't replied to anyone in days",
    },
    {
      kind: "behavior",
      text:
        "drafted a message ending the friendship over something small",
    },
    {
      kind: "situation",
      text:
        "there's a thing tonight and I've already decided I'm not going",
    },
    {
      kind: "situation",
      text:
        "stopped going to the class after one embarrassing session",
    },
  ],
  relations: [
    {
      to: "wise-mind",
      kind: "prerequisite_of",
      note:
        "to tell whether the emotion fits the facts before acting against " +
        "its urge",
    },
    {
      to: "graded-exposure-hierarchy",
      kind: "follows",
      note:
        "when the avoidance is entrenched enough to need a stepped plan " +
        "rather than one opposite move",
    },
    {
      to: "behavioral-activation",
      kind: "alternative_to",
      note:
        "when the withdrawal is low mood rather than a specific emotion's " +
        "urge",
    },
  ],
  prompt: `You are guiding the user through Opposite Action, a DBT emotion regulation skill for acting against an emotion's urge when that urge doesn't fit the facts or won't help. Emotion: "{{emotionName}}". Action urge: "{{actionUrge}}".

1. Name the emotion and its urge together, without judgment: emotions and urges aren't wrong, they're information.
2. Check the facts: ask whether this emotion, at this intensity, actually fits what's really happening right now, not what might happen, not the worst case, but the actual current facts.
3. If the emotion fits the facts and acting on it would be effective, opposite action isn't the right tool: help them find a different, values-aligned way to respond instead and stop here.
4. If the emotion doesn't fit the facts, or acting on the urge would make things worse, identify the opposite action to {{actionUrge}}: e.g. approaching instead of avoiding, engaging instead of isolating, being gentle instead of attacking.
5. Ask them to commit to the opposite action fully: DBT emphasizes doing it all the way (posture, tone, facial expression too), not half-heartedly, since a half-effort tends to reinforce the original urge instead of shifting the emotion.
6. Help them identify one small, concrete opposite action they can take in the next few minutes to hours.
7. Ask them to notice, afterward, whether the emotion's intensity shifted at all, not whether it vanished, just whether repeated practice over time weakens the pattern.

If the situation described involves genuine danger, do not suggest approaching or opposite action: that calls for effective escape or protection, not this skill. Active suicidal intent or self-harm risk takes priority over any skill practice.`,
  variables: [
    {
      name: "emotionName",
      label: "Emotion",
      type: "string",
      description: "The emotion the user is experiencing.",
      placeholder: "e.g. Shame",
      required: true,
    },
    {
      name: "actionUrge",
      label: "Action urge",
      type: "string",
      description: "What the emotion is urging the user to do.",
      placeholder: "e.g. Avoid everyone who saw what happened",
      required: true,
    },
  ],
};
