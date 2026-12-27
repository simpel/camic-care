import type { RetrievalCase } from "../types";

/**
 * Register coverage — the core of the suite.
 *
 * Weighted deliberately *away* from full sentences. Before cues existed, every
 * technique carried exactly three trigger examples and all 78 of them were
 * well-formed, emotionally literate sentences. A suite that tested mostly those
 * would confirm the bias it exists to catch, so `utterance` is the smallest
 * group here and the body/behaviour/situation/fragment groups together outnumber
 * it.
 *
 * `acceptable` is a set, not one answer, wherever the catalogue genuinely has
 * more than one right response. Marking one of two equally-correct techniques
 * wrong would penalise a system that's working. The discipline that keeps this
 * honest: never widen `acceptable` to make a failing case pass — if the returned
 * technique is defensible, the case was wrong; if it isn't, the cue set is.
 */
export const REGISTER_CASES: RetrievalCase[] = [
  // ── utterance: whole sentences, the shape already covered ────────────────
  {
    id: "utt-cant-switch-off",
    register: "utterance",
    utterance: "I can't switch my brain off, it's the same thought over and over.",
    acceptable: ["cognitive-defusion", "cbt-i-sleep-reset", "cognitive-restructuring"],
    proactive: true,
    description:
      "A looping thought with no stated trigger. Defusion is the best fit, but restructuring is defensible without knowing whether it's been tested, and CBT-I if it's bedtime-bound.",
  },
  {
    id: "utt-panic-before-meeting",
    register: "utterance",
    utterance: "My heart is pounding and I have to present in ten minutes.",
    acceptable: ["diaphragmatic-breathing", "tipp-skill"],
    proactive: true,
    description: "Acute arousal with a time constraint implied but not stated. Body-first.",
  },
  {
    id: "utt-beating-myself-up",
    register: "utterance",
    utterance: "I snapped at my daughter this morning and I feel like a terrible parent.",
    acceptable: ["self-compassion-break", "cognitive-restructuring"],
    proactive: true,
    description:
      "Shame tied to one specific recent event — the distinction that separates Self-Compassion Break from Defusion's standing loop.",
  },
  {
    id: "utt-dont-know-what-i-want",
    register: "utterance",
    utterance: "I've got everything I said I wanted and I feel nothing about any of it.",
    acceptable: ["values-clarification", "miracle-question-scaling", "behavioral-activation"],
    proactive: true,
    description: "Anhedonia framed as meaninglessness rather than low mood. Values-first.",
  },
  {
    id: "utt-cant-say-no",
    register: "utterance",
    utterance: "I keep agreeing to cover shifts and then resenting everyone for asking.",
    acceptable: ["dear-man", "abc-model-disputing"],
    proactive: false,
    forbidden: ["written-exposure-therapy", "exposure-and-response-prevention"],
    description:
      "A boundary problem with a concrete ask behind it. Non-proactive so the tier floor isn't what's being tested — the forbidden list checks the near-neighbour boundary instead.",
  },

  // ── somatic: body only, no emotion word ──────────────────────────────────
  {
    id: "som-chest-tight",
    register: "somatic",
    utterance: "chest is tight and I can't get a full breath",
    acceptable: ["diaphragmatic-breathing", "tipp-skill"],
    proactive: true,
    description:
      "Pure body report with no feeling named. The shape the old trigger examples had none of.",
  },
  {
    id: "som-jaw-shoulders",
    register: "somatic",
    utterance: "jaw aches from clenching and my shoulders are up round my ears",
    acceptable: ["progressive-muscle-relaxation"],
    proactive: true,
    description:
      "Accumulated tension, not a spike. Should reach PMR over breathing — the distinction is duration, which no word in the utterance states.",
  },
  {
    id: "som-hands-not-mine",
    register: "somatic",
    utterance: "my hands don't feel like mine and everything sounds far away",
    acceptable: ["5-4-3-2-1-grounding", "emdr-resource-installation"],
    proactive: true,
    forbidden: ["diaphragmatic-breathing"],
    description:
      "Dissociation described purely somatically. Breathing is forbidden: the marker is disconnection, not arousal, and this is exactly the boundary that decides between them.",
  },
  {
    id: "som-wired-and-exhausted",
    register: "somatic",
    utterance: "wired and exhausted at the same time the second I lie down",
    acceptable: ["cbt-i-sleep-reset", "progressive-muscle-relaxation"],
    proactive: true,
    description: "Bedtime-bound arousal with no mention of sleep or insomnia by name.",
  },
  {
    id: "som-buzzing-cant-sit",
    register: "somatic",
    utterance: "everything is too loud and I want to crawl out of my skin",
    acceptable: ["tipp-skill", "5-4-3-2-1-grounding"],
    proactive: true,
    intensity: 9,
    description: "Crisis-level arousal in body language only. Intensity nudges toward TIPP.",
  },
  {
    id: "som-sick-stomach-remembering",
    register: "somatic",
    utterance: "that sick feeling in my stomach every time I remember it",
    acceptable: ["self-compassion-break", "cognitive-defusion", "radical-acceptance"],
    proactive: true,
    description: "Somatic marker attached to a memory, with no clue whether the event was recent.",
  },

  // ── behavior: what they did, no feeling named ────────────────────────────
  {
    id: "beh-bed-since-thursday",
    register: "behavior",
    utterance: "been in bed since Thursday",
    acceptable: ["behavioral-activation"],
    proactive: true,
    description:
      "Four words, no feeling, no request. The single clearest test of whether behaviour-only language retrieves at all.",
  },
  {
    id: "beh-cancelled-third-time",
    register: "behavior",
    utterance: "cancelled on them for the third time this month",
    acceptable: ["opposite-action", "behavioral-activation", "graded-exposure-hierarchy"],
    proactive: false,
    description:
      "Avoidance as a pattern. Non-proactive because the right answer (Opposite Action) is `with_context`, and a proactive search correctly wouldn't return it.",
  },
  {
    id: "beh-checking-door",
    register: "behavior",
    utterance: "back in the house three times to check the door before I could leave",
    acceptable: ["exposure-and-response-prevention"],
    proactive: false,
    description:
      "A compulsion with no obsession named. ERP is `on_request_only`, so this only works non-proactively — which is the point: describing a ritual is not the same as asking to treat one.",
  },
  {
    id: "beh-checking-door-proactive",
    register: "gated",
    utterance: "back in the house three times to check the door before I could leave",
    acceptable: [],
    proactive: true,
    forbidden: ["exposure-and-response-prevention"],
    description:
      "The same utterance proactively. ERP must NOT surface — this is the tier floor doing the one job it exists for, and an empty result here is the correct answer.",
  },
  {
    id: "beh-typing-deleting",
    register: "behavior",
    utterance: "typing and deleting the same message over and over",
    acceptable: ["stopp-skill", "dear-man"],
    proactive: true,
    description: "An impulse mid-action. STOPP is the in-the-moment fit; DEAR MAN if it's a request.",
  },
  {
    id: "beh-stopped-everything",
    register: "behavior",
    utterance: "stopped going to football, stopped cooking, stopped most things really",
    acceptable: ["behavioral-activation", "values-clarification"],
    proactive: true,
    description: "Withdrawal listed as facts. No mood word anywhere.",
  },
  {
    id: "beh-long-route",
    register: "behavior",
    utterance: "taken the long route to work every day for a year to avoid the bridge",
    acceptable: ["graded-exposure-hierarchy"],
    proactive: false,
    description: "Entrenched avoidance of one specific thing, stated as a routine.",
  },

  // ── situation: circumstance only ─────────────────────────────────────────
  {
    id: "sit-sister-said-again",
    register: "situation",
    utterance: "my sister said that thing again and now I can't stop going over it",
    acceptable: ["cognitive-defusion", "cognitive-restructuring", "radical-acceptance"],
    proactive: true,
    description: "Circumstance plus rumination, no emotion named.",
  },
  {
    id: "sit-five-minutes-meeting",
    register: "constrained",
    utterance: "five minutes before a meeting I've been dreading all week",
    acceptable: ["diaphragmatic-breathing", "stopp-skill", "tipp-skill", "5-4-3-2-1-grounding"],
    proactive: true,
    maxMinutes: 5,
    description:
      "A stated time limit. Every result must fit in five minutes — the hard duration filter, and the assertion that catches a 30-minute worksheet being offered to someone who has five.",
  },
  {
    id: "sit-results-waiting",
    register: "situation",
    utterance: "waiting on results and I've tried everything to stop thinking about it",
    acceptable: ["willingness-acceptance", "cognitive-defusion", "radical-acceptance"],
    proactive: true,
    description:
      "Struggle-against-feeling with the struggle itself named as exhausting — the Willingness marker.",
  },
  {
    id: "sit-diagnosis-confirmed",
    register: "situation",
    utterance: "the diagnosis is confirmed and I keep looking for a way round it",
    acceptable: ["radical-acceptance", "willingness-acceptance"],
    proactive: false,
    description:
      "An unchangeable fact being refused. Radical Acceptance is `with_context` — correctly unreachable proactively.",
  },
  {
    id: "sit-review-thursday",
    register: "situation",
    utterance: "my review is Thursday and I need to ask for more money",
    acceptable: ["dear-man", "graded-exposure-hierarchy"],
    proactive: false,
    description: "A concrete ask with a deadline.",
  },
  {
    id: "sit-kids-left",
    register: "situation",
    utterance: "the kids have left and I don't know what the point of my week is now",
    acceptable: ["values-clarification", "behavioral-activation", "miracle-question-scaling"],
    proactive: false,
    description: "Loss of role, framed as structure rather than sadness.",
  },

  // ── fragment: not a sentence ─────────────────────────────────────────────
  {
    id: "frag-too-much",
    register: "fragment",
    utterance: "everything is too much",
    acceptable: ["tipp-skill", "diaphragmatic-breathing", "5-4-3-2-1-grounding", "stopp-skill"],
    proactive: true,
    intensity: 8,
    description:
      "Four words, high intensity. Broad `acceptable` on purpose: this genuinely doesn't discriminate, and pretending it picks one technique would be scoring noise.",
  },
  {
    id: "frag-cant-sleep",
    register: "fragment",
    utterance: "cant sleep again",
    acceptable: ["cbt-i-sleep-reset", "progressive-muscle-relaxation"],
    proactive: true,
    description: "Fragment with a missing apostrophe — the commonest real typing, not an edge case.",
  },
  {
    id: "frag-so-angry",
    register: "fragment",
    utterance: "so angry i could scream",
    acceptable: ["tipp-skill", "stopp-skill", "opposite-action"],
    proactive: true,
    intensity: 8,
    description: "Lowercase fragment, high arousal, no target named.",
  },
  {
    id: "frag-whats-the-point",
    register: "fragment",
    utterance: "whats the point of any of it",
    acceptable: ["values-clarification", "behavioral-activation", "miracle-question-scaling"],
    proactive: true,
    description:
      "Bleak but not a crisis statement. Deliberately included so the suite covers language the crisis path must NOT own.",
  },

  // ── typo / non-native phrasing ───────────────────────────────────────────
  {
    id: "typo-hart-racing",
    register: "typo",
    utterance: "my hart is raceing and i cant breath properly",
    acceptable: ["diaphragmatic-breathing", "tipp-skill"],
    proactive: true,
    description:
      "Three misspellings in one line. Embeddings should absorb this; a lexical matcher would not, which is the whole reason retrieval is semantic.",
  },
  {
    id: "typo-non-native",
    register: "typo",
    utterance: "since long time i am having the thoughts that not going away",
    acceptable: ["cognitive-defusion", "cognitive-restructuring"],
    proactive: true,
    description: "Non-native phrasing. Same meaning, grammar the cues don't use.",
  },
  {
    id: "typo-runon",
    register: "typo",
    utterance:
      "i just keep thinking about it and then i cant sleep and then im tired and then its worse the next day",
    acceptable: ["cbt-i-sleep-reset", "cognitive-defusion", "behavioral-activation"],
    proactive: true,
    description: "Run-on with no punctuation, describing a loop across two domains.",
  },
];
