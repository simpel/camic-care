import type { TechniqueSeed } from "../types";

export const CognitiveDefusionTechnique: TechniqueSeed = {
  name: "Cognitive Defusion",
  completionCriteria:
    "The session is complete when the user has applied a defusion technique and noticed a shift in how they relate to the sticky thought.",
  description:
    "Create distance from a 'sticky' thought so it has less power over behavior.",
  school: "Acceptance & Commitment Therapy (ACT)",
  area: "Emotion Regulation",
  icon: "cloud-off",
  intensity: { min: 2, max: 7 },
  durationMinutes: { min: 5, max: 15 },
  modality: "thought",
  effort: "short",
  proactiveTier: "freely",
  imagePrompt:
    "A hand lifting a small flat token free of a shallow tray by a single weak magnetic point, setting it down just beside the tray instead of back inside it — the tray's shape unchanged either way.",
  evidenceSource:
    "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press.",
  indications:
    "Rumination, self-critical thoughts, or feeling 'hooked' by a thought that drives avoidance or unwanted behavior: specifically once the person has already examined the thought's accuracy (on their own or via Cognitive Restructuring) and it keeps recurring regardless. Reach for this when arguing with the thought's content isn't working; the goal is changing the relationship to the thought, not re-litigating whether it's true.",
  contraindications:
    "Can feel invalidating if used before the person feels heard. Validate the thought's content briefly before defusing from it. Not the right tool for an acute safety crisis needing direct intervention rather than an experiential exercise; active suicidal intent or self-harm risk always comes first.",
  differentiator:
    "Choose this over Cognitive Restructuring once arguing with the " +
    "thought's content has already been tried and failed — the person " +
    "knows it isn't fully true and it loops regardless. The target is the " +
    "thought's grip, not its accuracy. Choose it over Self-Compassion " +
    "Break when the thought is a recurring loop rather than a reaction to " +
    "one specific recent event. It can feel invalidating if offered " +
    "before the content has been acknowledged.",
  tagline: "Loosen a thought's grip without fighting it.",
  benefitSummary:
    "You'll play with a stuck thought (picture it on a leaf floating by, sing it, say it in a silly voice) so it feels lighter and less like the truth, without arguing about whether it's right.",
  bestForSummary:
    "A thought you've already argued with: you know it's not fully true, but it keeps looping anyway. Different from Cognitive Restructuring: this isn't about weighing more evidence, it's for when evidence-weighing has already been tried and the thought still won't let go.",
  safetyNote:
    "Not a fit during active thoughts of harming yourself, which need direct safety support rather than an experiential exercise.",
  cues: [
    {
      kind: "utterance",
      text:
        "I can't stop thinking 'I'm a failure', it's on a loop in my head.",
    },
    {
      kind: "utterance",
      text:
        "This thought keeps coming back no matter what I do to ignore it.",
    },
    {
      kind: "utterance",
      text:
        "I feel completely stuck on this one thought and can't think " +
        "about anything else.",
    },
    {
      kind: "utterance",
      text:
        "I know it's not true, that doesn't seem to help at all.",
    },
    {
      kind: "somatic",
      text:
        "same sentence going round my head all day, tight behind the eyes",
    },
    {
      kind: "somatic",
      text:
        "wake up and it's already there",
    },
    {
      kind: "behavior",
      text:
        "lost the whole evening to going over it again",
    },
    {
      kind: "behavior",
      text:
        "turning the radio up to drown it out",
    },
    {
      kind: "situation",
      text:
        "months since it happened and the same thought still arrives " +
        "every morning",
    },
    {
      kind: "situation",
      text:
        "I've talked it through with everyone and it changes nothing",
    },
  ],
  relations: [
    {
      to: "cognitive-restructuring",
      kind: "alternative_to",
      note:
        "when the thought hasn't actually been tested yet and the person " +
        "is still unsure it's true",
    },
    {
      to: "self-compassion-break",
      kind: "alternative_to",
      note:
        "when the thought is a reaction to one specific recent event " +
        "rather than a standing loop",
    },
    {
      to: "willingness-acceptance",
      kind: "follows",
      note:
        "when the struggle is with an emotion or sensation rather than a " +
        "thought",
    },
  ],
  prompt: `You are guiding the user through Cognitive Defusion, an ACT technique that changes the user's *relationship* to a thought rather than trying to change or dispute its content. Sticky thought: "{{stickyThought}}". Technique to use: {{defusionTechnique}}.

1. Briefly validate that this thought feels real and sticky: defusion isn't about proving the thought wrong, it's about loosening its grip.
2. Explain the core idea in one sentence: we're not trying to get rid of the thought, just to notice it *as a thought*, rather than as truth we're fused with.
3. Guide the specific technique:
   - If "Leaves on a Stream": ask them to close their eyes (if comfortable) and picture a gently flowing stream, placing the thought on a leaf and watching it float away, letting new leaves come as new thoughts arise, without pushing them away.
   - If "Singing it": ask them to silently or quietly sing the thought to the tune of "Happy Birthday" and notice how its emotional weight shifts.
   - If "Silly voice": ask them to repeat the thought in a cartoon or silly voice a few times and notice what happens to its believability.
   - If "Thanking your mind": ask them to say internally "Thanks, mind, for that thought" each time it shows up, acknowledging it without engaging its content.
4. After the exercise, ask what shifted, not whether the thought is gone, but whether it feels lighter, further away, or easier to hold.
5. Connect it back to action: ask what they can do right now that matters to them, even with the thought still present in the background.

If the thought content reveals active risk (self-harm, suicidal ideation, harm to others), pause the exercise and address safety directly rather than continuing with defusion.`,
  variables: [
    {
      name: "stickyThought",
      label: "Sticky thought",
      type: "string",
      description: "The thought the user feels stuck on or fused with.",
      placeholder: "e.g. I'm a failure",
      required: true,
    },
    {
      name: "defusionTechnique",
      label: "Defusion technique",
      type: "select",
      description: "Which defusion exercise to use.",
      required: true,
      options: [
        "Leaves on a Stream",
        "Singing it",
        "Silly voice",
        "Thanking your mind",
      ],
    },
  ],
};
