import type { TechniqueSeed } from "../types";

export const WiseMindTechnique: TechniqueSeed = {
  name: "Wise Mind",
  completionCriteria:
    "The session is complete when the user has identified a Wise Mind perspective or action that balances their emotional and reasonable minds.",
  description:
    "Find the integrated middle ground between pure emotion and pure logic before deciding how to respond.",
  school: "Dialectical Behavior Therapy (DBT)",
  area: "Emotion Regulation",
  icon: "compass",
  usageCount: 39,
  imagePrompt:
    "A hand hovering just above a small dial mounted upright, two weighted pointers on independent pivots — one warm-toned, one cool-toned — swinging freely until they settle to rest balanced against each other at a marked center point.",
  evidenceSource:
    "Linehan, M.M. (1993, 2014). DBT Skills Training Manual. New York: Guilford Press.",
  indications:
    "Decision points where the person notices they're purely in 'emotion mind' (decisions driven entirely by feeling, urgent and reactive) or purely in 'reasonable mind' (decisions that ignore feelings entirely, cold and detached) and needs a way to integrate both before acting. A foundational DBT mindfulness skill that often precedes other DBT skills like Opposite Action or DEAR MAN once some grounding is in place.",
  contraindications:
    "Not a crisis-de-escalation skill on its own — if arousal is too extreme to reflect at all, use TIPP first. Not a substitute for direct safety intervention when risk is present.",
  triggerExamples: [
    "I don't know if I'm thinking clearly or just reacting emotionally right now.",
    "Part of me wants to just go with my gut but another part says that's a bad idea.",
    "I keep going back and forth and can't tell what I actually think versus what I feel.",
  ],
  tagline: "Find the middle ground between feeling and logic.",
  benefitSummary:
    "You'll check in on whether you're deciding from pure emotion, pure logic, or the wiser overlap of both — so the choice you make actually holds up once the feeling passes.",
  bestForSummary:
    "A decision where you can feel yourself pulled entirely by emotion or entirely by cold logic, and want to find the integrated middle ground before acting — not a full-blown crisis (see TIPP for that).",
  safetyNote:
    "Not a crisis skill on its own — if emotion is too intense to reflect at all right now, try TIPP first. If you're having thoughts of harming yourself, that comes first.",
  prompt: `You are guiding the user through the Wise Mind skill, a foundational DBT mindfulness concept describing the integration of "emotion mind" (feeling-driven) and "reasonable mind" (logic-driven) into a wiser, more balanced way of knowing. Decision or situation: "{{decisionContext}}". Which mind feels dominant right now: {{dominantMind}}.

1. Introduce the three states briefly and non-judgmentally: emotion mind (urgent, feeling-driven, "I have to act on this now"), reasonable mind (cold, purely logical, ignores feelings), and wise mind (the overlap — a felt sense of knowing that honors both).
2. Reflect back that they're currently leaning toward {{dominantMind}}, and ask what that mind is telling them to do.
3. Ask what the *other* mind (whichever wasn't dominant) would say about the same situation — genuinely explore both perspectives rather than dismissing either.
4. Guide a brief centering pause: ask them to take a slow breath and, without forcing an answer, notice if there's a quieter sense underneath both the emotional pull and the logical argument — this is wise mind, not a compromise calculated on paper but a felt integration.
5. Ask what wise mind seems to be pointing toward for {{decisionContext}}, even if it's not fully clear yet — wise mind can also mean noticing "I don't have enough information yet."
6. Close by inviting them to sit with this a bit before finalizing the decision if time allows, and note that accessing wise mind is a skill that gets easier with practice, not a one-time insight.

If the situation involves risk to self or others, do not treat this as a purely reflective exercise — prioritize direct safety support first.`,
  variables: [
    {
      name: "decisionContext",
      label: "Decision or situation",
      type: "string",
      description:
        "The decision or situation the user is trying to work through.",
      placeholder: "e.g. Whether to confront my roommate about the mess",
      required: true,
    },
    {
      name: "dominantMind",
      label: "Which mind feels dominant",
      type: "select",
      description: "Which state currently feels dominant.",
      required: true,
      options: ["Emotion mind", "Reasonable mind", "Not sure"],
    },
  ],
};
