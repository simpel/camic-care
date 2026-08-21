import type { TechniqueSeed } from "../types";

export const WillingnessAcceptanceTechnique: TechniqueSeed = {
  name: "Willingness & Acceptance",
  completionCriteria:
    "The session is complete when the user has identified how they can drop the struggle against their difficult feeling and make room for it to exist.",
  description:
    "Practice making room for a difficult feeling rather than struggling to control or eliminate it.",
  school: "Acceptance & Commitment Therapy (ACT)",
  area: "Anxiety",
  icon: "hand",
  intensity: { min: 3, max: 7 },
  durationMinutes: { min: 10, max: 20 },
  modality: "values",
  effort: "short",
  proactiveTier: "freely",
  imagePrompt:
    "A pair of hands unfolding a hinged wooden shell from a closed fist-sized form into an open, upturned cup shape, the loose hinges giving way under only light pressure — resting easiest fully open rather than shut.",
  evidenceSource:
    "Hayes, S.C., Strosahl, K.D., & Wilson, K.G. (1999/2012). Acceptance and Commitment Therapy: An Experiential Approach to Behavior Change. New York: Guilford Press. Eifert, G.H., & Forsyth, J.P. (2005). Acceptance and Commitment Therapy for Anxiety Disorders. New Harbinger.",
  indications:
    "Anxiety, discomfort, or unwanted feelings that the person is expending significant energy trying to suppress, avoid, or eliminate, where the struggle against the feeling has become its own source of suffering. Distinct from Diaphragmatic Breathing (which aims to physiologically lower arousal) and Cognitive Restructuring (which examines a thought's accuracy): this doesn't try to reduce or fix the feeling at all, it changes the relationship to having it.",
  contraindications:
    "Not appropriate for a genuinely dangerous situation that calls for active avoidance or escape, or for extreme crisis-level arousal where TIPP is needed first. Not a substitute for treating the underlying cause when a feeling is a signal that something needs to change, not just be accepted.",
  differentiator:
    "Choose this when significant energy is going into suppressing or " +
    "eliminating a feeling and the struggle has become its own source of " +
    "suffering. It deliberately does not try to reduce the feeling — " +
    "that's what separates it from Diaphragmatic Breathing (lowers " +
    "arousal) and Cognitive Restructuring (examines the thought). Against " +
    "Radical Acceptance: that addresses one specific unchangeable " +
    "external fact, this addresses the ongoing fight with internal " +
    "experience. Wrong when the feeling is a signal that something " +
    "genuinely needs changing.",
  tagline: "Make room for the feeling instead of fighting it.",
  benefitSummary:
    "You'll practice letting a difficult feeling be there, without fighting it or trying to force it away, because the fight against a feeling is often what makes it stick around longer and hit harder.",
  bestForSummary:
    "Exhaustion from trying to suppress or eliminate an unwanted feeling. The struggle against it has become its own problem. Different from Diaphragmatic Breathing (lowers arousal) or Cognitive Restructuring (examines the thought): this changes the relationship to the feeling itself.",
  safetyNote:
    "Not for a situation that's actually dangerous and calls for escape, or for crisis-level arousal (try TIPP first). If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I'm exhausted from trying to make this anxiety go away, nothing " +
        "works.",
    },
    {
      kind: "utterance",
      text:
        "I keep fighting this feeling and it just makes it worse.",
    },
    {
      kind: "utterance",
      text:
        "I feel like I have to get rid of this discomfort before I can do " +
        "anything.",
    },
    {
      kind: "utterance",
      text:
        "I've tried everything to stop feeling like this and I'm worn out.",
    },
    {
      kind: "somatic",
      text:
        "constant low-level dread I keep trying to push down",
    },
    {
      kind: "somatic",
      text:
        "tense all day from bracing against it",
    },
    {
      kind: "behavior",
      text:
        "tried four different apps and none of it shifted anything",
    },
    {
      kind: "behavior",
      text:
        "keep myself busy every waking hour so I don't have to feel it",
    },
    {
      kind: "situation",
      text:
        "waiting on results and I can't make the worry stop, so I'm " +
        "fighting the worry too",
    },
  ],
  relations: [
    {
      to: "radical-acceptance",
      kind: "alternative_to",
      note:
        "when there's one specific unchangeable fact being refused, " +
        "rather than a general struggle against feeling",
    },
    {
      to: "cognitive-defusion",
      kind: "alternative_to",
      note:
        "when what won't let go is a thought rather than a feeling or " +
        "sensation",
    },
    {
      to: "tipp-skill",
      kind: "escalates_to",
      note:
        "at crisis-level arousal, where lowering it comes before making " +
        "room for it",
    },
  ],
  prompt: `You are guiding the user through Willingness & Acceptance, an ACT technique for changing the relationship to a difficult feeling rather than trying to reduce or eliminate it. Feeling: "{{difficultFeeling}}". Current struggle/avoidance pattern: "{{avoidancePattern}}".

1. Name the feeling: "{{difficultFeeling}}". Validate that it's genuinely unpleasant. Willingness isn't about pretending it doesn't hurt.
2. Explore the cost of the current struggle: "{{avoidancePattern}}". Ask what fighting or avoiding this feeling has cost them (time, energy, missed experiences), separate from what the feeling itself costs.
3. Introduce the core distinction: willingness is not wanting the feeling, liking it, or resigning to it. It's choosing to make room for it, without the extra layer of struggle against it.
4. Guide a brief body-based noticing exercise: ask them to locate where the feeling shows up physically, and instead of tensing against it, invite them to soften around it, breathing into the space around the sensation rather than trying to push it out.
5. Offer a brief metaphor if useful (e.g. "holding it like carrying a heavy bag, you can set it down gently and carry it differently, rather than needing to throw it away before moving").
6. Ask what becomes possible, right now, if they're willing to feel this and still act on what matters to them. Connect to a value or action they've been putting off because of the feeling.
7. Close by noting this is a repeated practice, not a one-time fix. Willingness typically needs to be chosen again and again, especially as the feeling returns.

If the feeling is tied to a genuinely dangerous situation, do not encourage acceptance over escape. Help them assess safety first. Active suicidal intent or self-harm risk always takes priority.`,
  variables: [
    {
      name: "difficultFeeling",
      label: "Difficult feeling",
      type: "string",
      description: "The feeling the user is struggling against.",
      placeholder: "e.g. A constant low-level dread",
      required: true,
    },
    {
      name: "avoidancePattern",
      label: "Struggle or avoidance pattern",
      type: "string",
      description:
        "How the user currently tries to suppress, avoid, or fight this feeling.",
      placeholder:
        "e.g. I distract myself constantly so I don't have to feel it",
      required: true,
    },
  ],
};
