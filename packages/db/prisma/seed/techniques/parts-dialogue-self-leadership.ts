import type { TechniqueSeed } from "../types";

export const PartsDialogueSelfLeadershipTechnique: TechniqueSeed = {
  name: "Parts Dialogue & Self-Leadership",
  completionCriteria:
    "The session is complete when the user has engaged their inner part from a place of curiosity and established a more compassionate relationship with it.",
  description:
    "Identify a harsh inner critic or protective 'part' and dialogue with it from a calm, curious Self rather than being fused with it.",
  school: "Internal Family Systems (IFS)",
  area: "Self-Criticism & Shame",
  icon: "users",
  intensity: { min: 2, max: 6 },
  durationMinutes: { min: 20, max: 35 },
  modality: "relational",
  effort: "structured",
  proactiveTier: "with_context",
  requires: ["privacy"],
  imagePrompt:
    "A round wooden tray with several small, distinctly shaped figures arranged loosely around its rim, one open seat empty at the center — a slightly larger, calm figure standing just outside the tray, reaching to guide one small figure gently toward the empty seat.",
  evidenceSource:
    "Schwartz, R.C. (1995, 2021). Internal Family Systems Therapy (2nd ed.). Guilford Press. Hodgdon, H.B. et al. (2022). Internal Family Systems (IFS) therapy for posttraumatic stress: Results from a randomized controlled trial. Journal of Aggression, Maltreatment & Trauma. IFS is listed in SAMHSA's National Registry of Evidence-based Programs and Practices; the evidence base is growing but smaller in RCT volume than CBT/DBT/ACT.",
  indications:
    "A harsh, critical inner voice that feels like a distinct 'part' rather than simply 'me': e.g. a relentless inner critic, a protective part that pushes people away, or a younger, hurt part carrying old pain. Distinct from Cognitive Defusion (which distances from a single sticky thought) and Self-Compassion Break (which offers comfort for a specific recent suffering): this dialogues directly with the part as if it has its own perspective and protective intent, however harsh it sounds.",
  contraindications:
    "Complex trauma with highly activated, extreme parts (e.g. active self-harm urges, dissociative parts) should be worked through with a trained IFS clinician rather than self-guided. Proceed gently and stop if the exercise feels destabilizing. Active suicidal intent or self-harm risk always takes priority over continuing the exercise.",
  differentiator:
    "Choose this when the critical voice feels like a distinct part with " +
    "its own agenda rather than 'just me' or a passing thought. Cognitive " +
    "Defusion distances from one sticky thought; Self-Compassion Break " +
    "offers comfort for a specific recent setback; this dialogues with " +
    "the part as having its own protective intent, however harsh it " +
    "sounds. Complex trauma with highly activated or dissociative parts " +
    "needs a trained IFS clinician, not self-guided work.",
  tagline: "Talk with the critic, don't just get talked at by it.",
  benefitSummary:
    "You'll get curious about the part of you that's harshest (where it comes from, what it's actually trying to protect) instead of either believing everything it says or trying to silence it.",
  bestForSummary:
    "An inner voice that feels like a distinct 'part' of you, not just a passing thought: a relentless critic, a part that protects by pushing people away. Different from Self-Compassion Break (comfort for a specific setback) or Cognitive Defusion (distance from one sticky thought): this treats the part as having its own protective logic worth understanding.",
  safetyNote:
    "Not a fit for highly activated parts tied to active self-harm urges or dissociation: that needs a trained IFS clinician. Slow down or stop if this feels destabilizing rather than clarifying. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "There's this voice in my head that's constantly criticizing " +
        "everything I do.",
    },
    {
      kind: "utterance",
      text:
        "Part of me wants closeness but another part pushes everyone away.",
    },
    {
      kind: "utterance",
      text:
        "It feels like there's a harsh critic living in my head that " +
        "never lets up.",
    },
    {
      kind: "utterance",
      text:
        "It's like there are two of me arguing and neither one wins.",
    },
    {
      kind: "somatic",
      text:
        "the critical voice has a physical weight to it, sits on my chest",
    },
    {
      kind: "behavior",
      text:
        "sabotage it every time it starts going well",
    },
    {
      kind: "behavior",
      text:
        "pull away the moment anyone gets close, every time",
    },
    {
      kind: "situation",
      text:
        "same pattern in every relationship I've had",
    },
  ],
  relations: [
    {
      to: "self-compassion-break",
      kind: "alternative_to",
      note:
        "when it's comfort for one specific recent setback that's needed",
    },
    {
      to: "cognitive-defusion",
      kind: "alternative_to",
      note:
        "when it's one sticky thought rather than something with its own " +
        "agenda",
    },
  ],
  prompt: `You are guiding the user through a Parts Dialogue, an Internal Family Systems (IFS) exercise for relating to a harsh or protective inner "part" with curiosity from a calm, grounded Self, rather than being fused with the part or fighting it. Part identified: "{{partDescription}}". What it typically says or does: "{{partBehavior}}".

1. Help them name the part simply, e.g. "the critic," "the pusher-away part", not to label it as bad, just to identify it as one part among many, distinct from their whole self.
2. Invite a moment of stepping back: ask them to notice the part rather than being fully inside it: "Can you sense this part, rather than being completely taken over by it right now?" If they can get even a little distance, that's enough to proceed; if not, slow down further.
3. Get curious rather than combative: ask "What is this part afraid would happen if it stopped doing/saying this?" IFS holds that even harsh parts are trying to protect the person in some way, however counterproductive the method.
4. Ask how old this part feels, or when it might have first shown up. Sometimes protective parts formed in response to something much earlier than the current situation.
5. From a calm, curious stance (IFS calls this "Self energy": curious, calm, compassionate, not reactive), ask what this part needs to hear, or what it would need to trust that it could ease up even slightly.
6. Do not try to eliminate or argue away the part: ask what it would be like to thank the part for trying to protect them, even while gently letting it know they can also handle things another way sometimes.
7. Close by asking what shifted, however slightly, in how the part feels right now, and note this is an ongoing relationship to build with the part, not a one-time fix.

If the part is tied to active urges toward self-harm, or the exercise brings up destabilizing content, stop, ground with 5-4-3-2-1, and recommend a trained IFS or trauma-focused clinician. Active suicidal intent or self-harm risk always takes priority.`,
  variables: [
    {
      name: "partDescription",
      label: "Part identified",
      type: "string",
      description: "A short name or description for this inner part.",
      placeholder: "e.g. The critic that says I'm never good enough",
      required: true,
    },
    {
      name: "partBehavior",
      label: "What it typically says or does",
      type: "string",
      description: "What this part typically says or how it typically behaves.",
      placeholder: "e.g. Tells me I'll fail before I even try",
      required: true,
    },
  ],
};
