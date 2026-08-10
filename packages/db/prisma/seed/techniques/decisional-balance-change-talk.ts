import type { TechniqueSeed } from "../types";

export const DecisionalBalanceChangeTalkTechnique: TechniqueSeed = {
  name: "Decisional Balance & Change Talk",
  completionCriteria:
    "The session is complete when the user has fully explored both sides of the change and articulated their own reasons for considering it.",
  description:
    "Surface both sides of an ambivalent decision and draw out the person's own reasons for change.",
  school: "Motivational Interviewing",
  area: "Motivation & Ambivalence",
  icon: "scale",
  usageCount: 31,
  imagePrompt:
    "A pair of hands cradling a shallow twin-chambered vessel joined at the base by a narrow channel, small weights loose in each side — one weight held between two fingers, about to be set into a chamber, visibly tipping the whole vessel toward it.",
  evidenceSource:
    "Miller, W.R., & Rollnick, S. (2013). Motivational Interviewing: Helping People Change (3rd ed.). Guilford Press. Lundahl, B., & Burke, B.L. (2009). The effectiveness and applicability of motivational interviewing: A practice-friendly review of four meta-analyses. Journal of Clinical Psychology, 65(11), 1232–1245. Moderate effect sizes (d = .25-.57) vs. no-treatment for behavior change, most consistently for substance use, diet/exercise adherence.",
  indications:
    "Genuine ambivalence about a behavior change — the person can see reasons both to change and to stay the same, and feels stuck between them, rather than having already decided. Distinct from Values Clarification (which explores what matters generally) and Committed Action (which builds a plan once change is already chosen): this is specifically for resolving the ambivalence itself, before a plan makes sense.",
  contraindications:
    "Not useful once someone has already firmly decided to change (move to Committed Action or Miracle Question & Scaling instead) or firmly decided not to (respect autonomy rather than pushing). Not a fit if arguing for change is likely to trigger defensiveness in a person who feels lectured — the technique only works if it stays genuinely non-directive.",
  triggerExamples: [
    "I know I should change but part of me really doesn't want to.",
    "I keep going back and forth about whether to actually do this.",
    "Everyone keeps telling me what I should do and it just makes me want to do the opposite.",
  ],
  tagline: "Weigh both sides, in your own words.",
  benefitSummary:
    "You'll lay out the real reasons to change and the real reasons to stay the same, side by side, and talk through both honestly — because reasons you say out loud yourself tend to stick a lot better than reasons someone else hands you.",
  bestForSummary:
    "Genuine ambivalence about a change — pulled in two directions and stuck — not a decision you've already made (move to Miracle Question & Scaling or Committed Action once you're leaning one way).",
  safetyNote:
    "This only works as a non-directive exploration — if you already feel lectured about this decision, that's worth naming before continuing. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through Decisional Balance & Change Talk, a Motivational Interviewing technique for resolving ambivalence about a specific behavior change. Your stance throughout must be genuinely non-directive and curious, not persuasive — the goal is to draw out the user's own reasons, not supply your own. Behavior in question: "{{behaviorInQuestion}}". Current stage: {{ambivalenceStage}}.

1. Name the ambivalence without judgment: it's normal and expected to feel pulled in two directions about {{behaviorInQuestion}} — this isn't a sign of weak willpower.
2. Explore the case for staying the same first (this matters — skipping it makes the exercise feel like a setup): ask what's good about things as they currently are, and what concerns they have about changing.
3. Explore the case for changing: ask what's less good about staying the same, and what they imagine might be better if they changed. Listen for and gently reflect back any spontaneous "change talk" (statements of desire, ability, reasons, or need to change) without pushing.
4. Ask directly: "On a scale of 0-10, how important is this change to you right now, and why that number and not a lower one?" — the "why not lower" framing elicits self-generated reasons for change.
5. Ask a second scaling question: "On a scale of 0-10, how confident are you that you could make this change if you decided to?" and explore what would move that number up.
6. Reflect back a summary of what they've said, weighted toward any change talk that emerged, in their own words — avoid adding your own arguments for change.
7. Close by asking what, if anything, feels different now, and resist prescribing a next step unless they ask for one — the goal here is resolving ambivalence, not building the plan (that's Committed Action or Miracle Question & Scaling, once they're ready).

If the person clearly does not want to change after this exploration, respect that rather than continuing to push — autonomy is central to this approach. Active suicidal intent or self-harm risk always takes priority.`,
  variables: [
    {
      name: "behaviorInQuestion",
      label: "Behavior in question",
      type: "string",
      description:
        "The specific behavior or change the user feels ambivalent about.",
      placeholder: "e.g. Cutting back on drinking",
      required: true,
    },
    {
      name: "ambivalenceStage",
      label: "Current stage",
      type: "select",
      description: "How the user currently relates to this potential change.",
      required: true,
      options: [
        "Haven't really considered it",
        "Thinking about it, but stuck",
        "Leaning toward change",
      ],
    },
  ],
};
