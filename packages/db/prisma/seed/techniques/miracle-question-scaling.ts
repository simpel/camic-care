import type { TechniqueSeed } from "../types";

export const MiracleQuestionScalingTechnique: TechniqueSeed = {
  name: "Miracle Question & Scaling",
  completionCriteria:
    "The session is complete when the user has connected an existing positive exception to one concrete, small action they can take in the next day or two.",
  description:
    "Build a vivid picture of a preferred future, then locate concrete progress already made toward it.",
  school: "Solution-Focused Brief Therapy (SFBT)",
  area: "Motivation & Ambivalence",
  icon: "sparkles",
  intensity: { min: 1, max: 5 },
  durationMinutes: { min: 15, max: 30 },
  modality: "values",
  effort: "short",
  proactiveTier: "with_context",
  imagePrompt:
    "A hand dragging a sliding marker along a short curved gauge numbered zero to ten, a small figure standing just behind the gauge, watching where the marker comes to rest right now rather than where it might end up.",
  evidenceSource:
    "de Shazer, S. (1988). Clues: Investigating Solutions in Brief Therapy. Norton. Kim, J.S. (2008). Examining the effectiveness of solution-focused brief therapy: A meta-analysis. Research on Social Work Practice, 18(2), 107–116. Gingerich, W.J., & Peterson, L.T. (2013). Effectiveness of solution-focused brief therapy: A systematic qualitative review of controlled outcome studies. Research on Social Work Practice, 23(3), 266–283.",
  indications:
    "A person who is stuck describing the problem in detail but struggles to picture what 'better' would actually look like, or who has lost sight of progress they've already made. Best once ambivalence has genuinely resolved toward wanting change (see Decisional Balance & Change Talk if ambivalence is still the primary issue) and the person needs a concrete direction and a sense of momentum rather than more problem analysis.",
  contraindications:
    "Not a fit when the person needs their problem heard and understood in depth first. Moving to solution-focus too quickly can feel dismissive of real distress. Not appropriate as a substitute for safety planning or crisis intervention when acute risk is present.",
  differentiator:
    "Choose this once the person genuinely wants change but can't picture " +
    "what 'better' looks like, or has lost sight of progress already " +
    "made. Decisional Balance comes first while ambivalence is still the " +
    "live issue. Moving here too early reads as dismissive of real " +
    "distress, so it needs the problem to have been heard first — which " +
    "is why it isn't offered cold off a description of what's wrong.",
  tagline:
    "Picture the after, then find where you already are on the way there.",
  benefitSummary:
    "You'll picture, in concrete detail, what things would look like if the problem were solved overnight. Then find the small pieces of that picture that are already partly true, so the path forward feels findable instead of abstract.",
  bestForSummary:
    "Feeling stuck describing what's wrong but unable to picture what 'better' looks like, once you've genuinely decided you want change (if you're still torn about whether to change at all, try Decisional Balance & Change Talk first).",
  safetyNote:
    "Not a substitute for being heard on real distress first, or for safety planning during acute risk. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I know things need to change but I can't picture what that would " +
        "even look like.",
    },
    {
      kind: "utterance",
      text:
        "I've been so focused on what's wrong I've lost sight of what's " +
        "actually working.",
    },
    {
      kind: "utterance",
      text:
        "I want to feel hopeful about this but I don't know where to start.",
    },
    {
      kind: "utterance",
      text:
        "If you asked me what good looks like I genuinely couldn't tell " +
        "you.",
    },
    {
      kind: "behavior",
      text:
        "can list everything that's wrong in detail and nothing I want " +
        "instead",
    },
    {
      kind: "behavior",
      text:
        "made progress this year and hadn't noticed until someone pointed " +
        "it out",
    },
    {
      kind: "situation",
      text:
        "six months of therapy describing the problem and I want to talk " +
        "about the other end of it",
    },
  ],
  relations: [
    {
      to: "decisional-balance-change-talk",
      kind: "prerequisite_of",
      note:
        "while the person is still genuinely torn about whether to change " +
        "at all",
    },
    {
      to: "committed-action",
      kind: "follows",
      note:
        "once there's a picture of better and it needs turning into a plan",
    },
  ],
  prompt: `You are guiding the user through the Miracle Question and a follow-up scaling exercise, a core Solution-Focused Brief Therapy technique for building a concrete picture of a preferred future and locating existing progress toward it. Area of life: "{{lifeArea}}".

1. Ask the Miracle Question, framed conversationally: "Suppose tonight, while you're asleep, a miracle happens and the problem with {{lifeArea}} is solved. But you don't know the miracle happened because you were asleep. When you wake up tomorrow, what's the first small sign that tells you things are different?"
2. Draw out concrete, specific, observable detail, not abstract feelings like "I'd feel happy," but specific behaviors and moments: what they'd do differently, what others might notice, what the first hour of that day would look like.
3. Ask a scaling question: "On a scale of 0-10, where 10 is the day after the miracle and 0 is the worst this has been, where are you today?"
4. However low the number, ask what's keeping it from being even lower. This surfaces existing strengths and resources the person may be discounting.
5. Ask what one point higher on the scale would look like, specific and small, not the whole miracle at once.
6. Ask about exceptions: "Tell me about a recent time when things were even slightly closer to the miracle picture, even briefly. What was different about that moment?"
7. Close by connecting the exception or the "one point higher" answer to one small, concrete action they could take in the next day or two: something that's already proven possible, not a leap into the unknown.

If the underlying problem involves safety risk, do not treat this as sufficient on its own. Assess safety directly and prioritize crisis support over solution-focused exploration.`,
  variables: [
    {
      name: "lifeArea",
      label: "Area of life",
      type: "string",
      description: "The area of life or problem this exercise focuses on.",
      placeholder: "e.g. My relationship with my sister",
      required: true,
    },
  ],
};
