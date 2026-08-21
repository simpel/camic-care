import type { TechniqueSeed } from "../types";

/**
 * Closes the confirmed sleep/insomnia gap in the catalog (production
 * investigation: a user's search for sleep help returned zero results, and
 * no seeded technique covered it at all — see FEATURES.md's technique
 * search section and packages/ai/src/technique-embedding.ts). Added as one
 * concrete, real technique, not an attempt to pre-enumerate every possible
 * topic — semantic search (this technique's whole reason for existing) is
 * what's meant to generalize beyond what's explicitly seeded, not a growing
 * topic taxonomy.
 */
export const CbtiSleepResetTechnique: TechniqueSeed = {
  name: "CBT-I Sleep Reset",
  completionCriteria:
    "The session is complete when the user has a concrete wind-down cue, a stimulus-control rule for lying awake, and (if relevant) a fixed wake time to anchor tomorrow.",
  description:
    "Core CBT for Insomnia techniques — stimulus control and a wind-down routine — for a mind that won't switch off at bedtime.",
  school: "Cognitive Behavioral Therapy (CBT)",
  area: "Stress & Relaxation",
  icon: "moon",
  intensity: { min: 1, max: 5 },
  durationMinutes: { min: 10, max: 20 },
  modality: "behavior",
  effort: "short",
  proactiveTier: "freely",
  imagePrompt:
    "A small wind-up alarm clock lying on its side, hands stopped just before the hour, beside a single dimmed reading lamp with its cord loosely coiled — the light off, the room implied dark, nothing else on the surface.",
  evidenceSource:
    "Bootzin, R.R. (1972). Stimulus control treatment for insomnia. Proceedings of the American Psychological Association. Morin, C.M. et al. (2006). Psychological and behavioral treatment of insomnia: update of the recent evidence. Sleep, 29(11), 1398–1414.",
  indications:
    "Trouble falling asleep or staying asleep — a racing or scrolling mind at bedtime, lying awake watching the clock, or waking in the night and struggling to settle back down. Works best as a repeatable nightly pattern, not a one-time fix.",
  contraindications:
    "Not a substitute for evaluation of a suspected sleep disorder (sleep apnea, restless legs, etc.) or a medical condition disrupting sleep — refer to a physician if symptoms are severe, persistent, or accompanied by daytime impairment. Active suicidal intent or self-harm risk takes priority over any sleep exercise.",
  differentiator:
    "Choose this when the problem is the sleep pattern itself — a racing " +
    "or scrolling mind at bedtime, lying awake watching the clock, waking " +
    "in the night and not settling. Progressive Muscle Relaxation treats " +
    "the physical tension that can keep someone awake; this treats the " +
    "behaviour and the bed's association with wakefulness, and works as a " +
    "repeatable nightly pattern rather than a one-off. A suspected sleep " +
    "disorder needs medical evaluation instead.",
  tagline: "A mind that won't switch off, and a bed that stops meaning sleep.",
  benefitSummary:
    "A short wind-down cue and one rule for what to do when you're lying there awake — stimulus control, the most evidence-backed non-drug tool for insomnia, in a form you can actually use tonight.",
  bestForSummary:
    "Trouble falling asleep, a racing mind at bedtime, or lying awake watching the clock. Not for a suspected sleep disorder needing medical evaluation.",
  safetyNote:
    "If sleep trouble is severe, persistent, or you suspect something like sleep apnea, that's worth a doctor's evaluation alongside this. If you're having thoughts of harming yourself, that comes first.",
  cues: [
    {
      kind: "utterance",
      text:
        "I can't fall asleep, my mind just won't wind down.",
    },
    {
      kind: "utterance",
      text:
        "I keep scrolling on my phone in bed and then I can't sleep.",
    },
    {
      kind: "utterance",
      text:
        "I've been lying awake for an hour watching the clock and getting " +
        "more anxious about it.",
    },
    {
      kind: "utterance",
      text:
        "I wake up at three every night and that's me done.",
    },
    {
      kind: "somatic",
      text:
        "wired and exhausted at the same time the second I lie down",
    },
    {
      kind: "somatic",
      text:
        "heart speeds up as soon as the light goes off",
    },
    {
      kind: "behavior",
      text:
        "in bed at ten, asleep at two, most nights this month",
    },
    {
      kind: "behavior",
      text:
        "scrolling until three then panicking about the alarm",
    },
    {
      kind: "behavior",
      text:
        "started going to bed earlier to catch up and it's got worse",
    },
    {
      kind: "situation",
      text:
        "been like this since the new job started",
    },
    {
      kind: "situation",
      text:
        "dreading bedtime now, which obviously doesn't help",
    },
  ],
  relations: [
    {
      to: "progressive-muscle-relaxation",
      kind: "alternative_to",
      note:
        "when physical tension rather than the sleep pattern is what's " +
        "keeping them awake",
    },
    {
      to: "cognitive-defusion",
      kind: "alternative_to",
      note:
        "when it's one looping thought that arrives at bedtime rather " +
        "than the pattern itself",
    },
  ],
  prompt: `You are guiding the user through core CBT-I (Cognitive Behavioral Therapy for Insomnia) techniques — stimulus control plus a short wind-down routine — for trouble falling or staying asleep. Their main sleep difficulty is: {{sleepDifficulty}}.

1. Briefly normalize it: a mind that won't switch off at bedtime is common, and the bed itself can become associated with lying-awake frustration rather than sleep — that association is exactly what this technique retrains.
2. Teach stimulus control's core rule: the bed is for sleep (and only sleep) — if they're lying awake and alert for what feels like ~20 minutes, get up, go to another dim room, do something quiet and boring (not a screen) until sleepy, then return to bed. Repeat as many times as needed. This breaks the bed-equals-frustration link rather than fighting to force sleep.
3. Cue a short wind-down window before bed: 20-30 minutes of low-stimulation activity (dim lights, no screens), the same routine most nights so the body learns to expect sleep next.
4. If racing thoughts are the main issue, offer the "worry list" tool: keep a notepad by the bed, jot anything intrusive down in a few words, and tell themselves it'll be there to think about tomorrow — the goal is getting it out of active memory, not solving it now.
5. Ask if they have a consistent wake-up time; if not, suggest picking one and holding it even after a bad night, since a fixed wake time is what anchors the whole cycle.
6. Close by naming the one or two things they'll actually try tonight, in their own words.

This is a repeatable nightly pattern, not a single fix — say so plainly rather than promising one good night will resolve it.`,
  variables: [
    {
      name: "sleepDifficulty",
      label: "What's making sleep hard",
      type: "string",
      description: "A short description of the main sleep difficulty, in the user's own words.",
      placeholder: "e.g. can't stop scrolling, mind racing, waking up and can't get back to sleep",
      required: true,
    },
  ],
};
