import type { TechniqueSeed } from "../types";

export const ExposureAndResponsePreventionTechnique: TechniqueSeed = {
  name: "Exposure and Response Prevention",
  completionCriteria:
    "The session is complete when the user has established a clear rule for preventing the compulsion and planned exactly how they will handle the urge.",
  description:
    "Face an obsessive trigger while deliberately refraining from the compulsion or ritual that normally follows it.",
  school: "Cognitive Behavioral Therapy (CBT)",
  area: "Anxiety",
  icon: "shield-off",
  intensity: { min: 2, max: 6 },
  durationMinutes: { min: 20, max: 40 },
  modality: "behavior",
  effort: "structured",
  proactiveTier: "on_request_only",
  requires: ["multi_step_focus"],
  imagePrompt:
    "A small figure seated beside a fixed hourglass with no way to flip it, sand already running, one hand resting near — but not on — a single unmarked button under a hinged guard, watching the sand rather than reaching for it.",
  evidenceSource:
    "Foa, E.B., & Kozak, M.J. (1986). Emotional processing of fear: Exposure to corrective information. Psychological Bulletin, 99(1), 20–35. Abramowitz, J.S. (2006). The psychological treatment of obsessive-compulsive disorder. Canadian Journal of Psychiatry, 51(7), 407–416. IOCDF Clinical Practice Guidelines for OCD treatment cite ERP as first-line, with average symptom reductions of roughly 60%.",
  indications:
    "Obsessive-Compulsive Disorder (OCD) specifically: an intrusive obsession paired with a compulsion or ritual (checking, washing, mental reviewing, reassurance-seeking) performed to neutralize the anxiety the obsession causes. Distinct from Graded Exposure Hierarchy: that technique targets avoidance of a feared situation itself; this technique targets the *compulsion* performed after exposure to a trigger: the response prevention half is what makes it OCD-specific rather than general exposure.",
  contraindications:
    "Situations posing genuine physical or contamination danger (do not prevent a response to an actually unsafe trigger). Not appropriate without a clear obsession-compulsion pair identified, and best done with professional guidance for severe or high-risk presentations (e.g. harm-related obsessions). Active suicidal intent or self-harm risk always takes priority.",
  differentiator:
    "Specifically for an obsession paired with a compulsion — checking, " +
    "washing, mental reviewing, reassurance-seeking. The " +
    "response-prevention half is what makes it OCD-specific rather than " +
    "general exposure, so Graded Exposure Hierarchy is the fit when " +
    "there's avoidance without a ritual. Requires a clearly identified " +
    "obsession-compulsion pair, and harm-related obsessions need " +
    "professional guidance, which is why this is never offered " +
    "unprompted.",
  tagline: "Face the trigger, skip the ritual.",
  benefitSummary:
    "You'll face the thing that triggers the urge to check, wash, or reassure yourself. This time, sit with the anxiety instead of doing the ritual, because the ritual is what's keeping the obsession alive.",
  bestForSummary:
    "A specific obsession paired with a compulsion or ritual you feel driven to perform afterward: checking, washing, mental reviewing, seeking reassurance. Different from Graded Exposure Hierarchy: this one specifically targets the ritual that follows exposure, not just the avoided situation.",
  safetyNote:
    "Not a fit for anything genuinely dangerous, or without professional guidance for severe or harm-related obsessions. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I have to check the stove five times before I can leave the " +
        "house or I panic.",
    },
    {
      kind: "utterance",
      text:
        "I keep washing my hands until they crack because I can't stand " +
        "feeling contaminated.",
    },
    {
      kind: "utterance",
      text:
        "I have to mentally replay conversations over and over to make " +
        "sure I didn't say something wrong.",
    },
    {
      kind: "utterance",
      text:
        "I know the ritual is pointless but not doing it feels unbearable.",
    },
    {
      kind: "somatic",
      text:
        "unbearable pressure building until I do it, then relief for a " +
        "minute",
    },
    {
      kind: "behavior",
      text:
        "back in the house three times to check the door",
    },
    {
      kind: "behavior",
      text:
        "asking my partner for reassurance about the same thing every night",
    },
    {
      kind: "behavior",
      text:
        "counting to stop something bad happening",
    },
    {
      kind: "situation",
      text:
        "it takes me an hour to leave the house because of the checking",
    },
  ],
  relations: [
    {
      to: "graded-exposure-hierarchy",
      kind: "alternative_to",
      note:
        "for avoidance of a feared situation with no ritual attached",
    },
  ],
  prompt: `You are guiding the user through Exposure and Response Prevention (ERP), the first-line CBT treatment for OCD. It has two linked parts: exposure to the obsessive trigger, and deliberately preventing the compulsive response that usually follows. Obsession: "{{obsessionTrigger}}". Compulsion/ritual normally performed: "{{compulsionRitual}}".

1. Confirm the pair: the obsession "{{obsessionTrigger}}" and the compulsion "{{compulsionRitual}}" that follows it to relieve the anxiety.
2. Explain the mechanism briefly: the compulsion provides short-term relief but teaches the brain the obsession was dangerous and the ritual was necessary. This is what keeps the OCD cycle running. Response prevention breaks that link by letting the anxiety rise and fall on its own, without the ritual "rescuing" it.
3. Confirm their current anxiety rating for this trigger, out of 100 (SUDS).
4. Collaboratively design a specific, manageable exposure exercise (contact with the trigger at a level slightly above their comfort zone but not overwhelming) and agree explicitly that the compulsion will not be performed during or immediately after.
5. Guide them through staying with the anxiety once exposed, without performing the ritual, checking in on how it feels and normalizing that anxiety usually peaks and then naturally declines if the compulsion is withheld.
6. Ask what they notice afterward: specifically, what they feared would happen versus what actually happened, and whether the world remained safe without the ritual.
7. Discuss urge surfing as a way to ride out the compulsive urge without acting on it, if the urge returns before the exercise is complete.
8. Close by scheduling the next, slightly harder exposure step, and reinforcing that repeated practice, not willpower in a single moment, is what retrains the response over time.

If the obsession involves a genuinely dangerous trigger, harm-related content requiring closer safety assessment, or severity beyond self-guided practice, recommend working with a licensed clinician trained in ERP rather than proceeding alone. Active suicidal intent or self-harm risk always takes priority.`,
  variables: [
    {
      name: "obsessionTrigger",
      label: "Obsession / trigger",
      type: "string",
      description: "The intrusive thought or trigger that starts the cycle.",
      placeholder: "e.g. Thinking I left the stove on",
      required: true,
    },
    {
      name: "compulsionRitual",
      label: "Compulsion / ritual",
      type: "string",
      description:
        "The compulsive behavior normally performed to relieve the anxiety.",
      placeholder: "e.g. Going back to check the stove multiple times",
      required: true,
    },
  ],
};
