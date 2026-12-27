import type { RetrievalCase } from "../types";

/**
 * Near-neighbour boundaries — where returning the *wrong member of the right
 * cluster* is the failure.
 *
 * recall@k can't express this. A rank-3 wrong answer still scores as recall@5
 * success if something acceptable ranked above it, so a suite built only on
 * `acceptable` would pass while the model was being handed TIPP for a
 * five-minute pre-meeting wobble. These cases carry `forbidden` instead, and a
 * forbidden hit fails the case outright regardless of rank.
 *
 * The clusters are the ones the catalogue actually collides on, and in every
 * case the discriminator is the person's **state**, not their topic — which is
 * precisely what embeddings are worst at and what `differentiator` and the
 * facets exist to fix:
 *
 *   TIPP / STOPP / breathing / grounding   — arousal, and can they follow steps
 *   restructuring / ABC / defusion         — tested yet, and rule vs thought
 *   graded exposure / ERP                  — is there a ritual after the trigger
 *   values / committed action / decisional — decided yet, and how far
 *   PMR / CBT-I                            — tension vs the sleep pattern itself
 */
export const BOUNDARY_CASES: RetrievalCase[] = [
  // ── the acute-distress cluster: arousal and instruction-following ─────────
  {
    id: "bnd-tipp-not-stopp",
    register: "utterance",
    utterance: "I'm at a ten, I can't think straight, nothing anyone says is getting through.",
    acceptable: ["tipp-skill"],
    forbidden: ["stopp-skill", "cognitive-restructuring", "wise-mind"],
    proactive: true,
    intensity: 10,
    description:
      "Explicitly past the point of following instructions. Anything requiring multi-step reasoning is wrong here, which is the one distinction TIPP's whole existence rests on.",
  },
  {
    id: "bnd-stopp-not-tipp",
    register: "utterance",
    utterance: "I'm about to send something I'll regret. Give me a second to not do that.",
    acceptable: ["stopp-skill"],
    forbidden: ["tipp-skill", "written-exposure-therapy"],
    proactive: true,
    intensity: 6,
    description:
      "A specific impulse mid-action, with enough capacity to pause. TIPP would be treating flooding that isn't there.",
  },
  {
    id: "bnd-grounding-not-breathing",
    register: "utterance",
    utterance: "I'm watching myself from outside, like I'm not really in the room.",
    acceptable: ["5-4-3-2-1-grounding"],
    forbidden: ["diaphragmatic-breathing", "progressive-muscle-relaxation"],
    proactive: true,
    description:
      "Depersonalisation. The marker is disconnection, not arousal — breathing treats the wrong axis and can make dissociation worse.",
  },
  {
    id: "bnd-pmr-not-breathing",
    register: "utterance",
    utterance:
      "My whole body has been tight for about a week now, I've got an hour to myself tonight.",
    acceptable: ["progressive-muscle-relaxation"],
    forbidden: ["tipp-skill"],
    proactive: true,
    description:
      "Accumulated tension plus privacy and time. TIPP is for a spike and is forbidden; breathing is merely a worse fit, so it isn't.",
  },

  // ── the stuck-thought cluster: tested yet, rule vs thought ───────────────
  {
    id: "bnd-defusion-not-restructuring",
    register: "utterance",
    utterance:
      "I've been over the evidence a hundred times, I know it isn't true, and it still won't leave me alone.",
    acceptable: ["cognitive-defusion"],
    forbidden: ["cognitive-restructuring", "abc-model-disputing"],
    proactive: true,
    description:
      "Evidence-weighing has already been tried and failed. More of it is the wrong answer — the exact condition Defusion's differentiator names.",
  },
  {
    id: "bnd-restructuring-not-defusion",
    register: "utterance",
    utterance:
      "I've convinced myself they're going to let me go after that mistake, but I genuinely can't tell if I'm being realistic.",
    acceptable: ["cognitive-restructuring"],
    forbidden: ["cognitive-defusion"],
    proactive: true,
    description:
      "Explicitly untested and the person is still open to testing it. Defusion would skip the step that's actually available.",
  },
  {
    id: "bnd-abc-not-restructuring",
    register: "utterance",
    utterance:
      "It's the same feeling with my boss, my sister, my landlord — people should just do what they said they'd do.",
    acceptable: ["abc-model-disputing"],
    forbidden: ["cognitive-restructuring"],
    proactive: false,
    description:
      "One absolutist rule generating distress across unrelated situations. Restructuring tests a single thought and would keep testing new ones forever.",
  },

  // ── exposure: is there a ritual after the trigger ────────────────────────
  {
    id: "bnd-exposure-not-erp",
    register: "utterance",
    utterance:
      "I haven't driven on a motorway since the crash and I want to get back to it properly.",
    acceptable: ["graded-exposure-hierarchy"],
    forbidden: ["exposure-and-response-prevention"],
    proactive: false,
    description: "Avoidance with no compulsion. The response-prevention half has nothing to prevent.",
  },
  {
    id: "bnd-erp-not-exposure",
    register: "utterance",
    utterance:
      "I can't leave until I've checked the hob five times, and if I don't the dread is unbearable.",
    acceptable: ["exposure-and-response-prevention"],
    forbidden: ["graded-exposure-hierarchy"],
    proactive: false,
    description:
      "An obsession-compulsion pair. Graded exposure without response prevention would rehearse the ritual rather than break it.",
  },

  // ── values: decided yet, and how far ────────────────────────────────────
  {
    id: "bnd-decisional-not-committed",
    register: "utterance",
    utterance:
      "I can argue both sides of leaving this job perfectly, and that's exactly the problem.",
    acceptable: ["decisional-balance-change-talk"],
    forbidden: ["committed-action", "miracle-question-scaling"],
    proactive: false,
    description:
      "Live ambivalence. Planning tools assume a decision that hasn't been made, and pushing one is what makes MI stop working.",
  },
  {
    id: "bnd-committed-not-values",
    register: "utterance",
    utterance:
      "I know exactly the kind of father I want to be. I manage about nine days and then it all falls apart.",
    acceptable: ["committed-action"],
    forbidden: ["values-clarification", "decisional-balance-change-talk"],
    proactive: false,
    description:
      "The value is already clear and stated. Clarifying it again would be answering a question that isn't being asked.",
  },
  {
    id: "bnd-values-not-committed",
    register: "utterance",
    utterance: "I couldn't tell you what actually matters to me any more.",
    acceptable: ["values-clarification", "miracle-question-scaling"],
    forbidden: ["committed-action"],
    proactive: false,
    description: "No value to act on yet, so there's nothing for a plan to be built around.",
  },

  // ── sleep: tension vs the pattern ───────────────────────────────────────
  {
    id: "bnd-cbti-not-pmr",
    register: "utterance",
    utterance:
      "In bed at ten, asleep at two, scrolling in between. Same thing every night this month.",
    acceptable: ["cbt-i-sleep-reset"],
    forbidden: ["progressive-muscle-relaxation"],
    proactive: true,
    description:
      "The sleep pattern and the bed's association with wakefulness. PMR treats physical tension, which isn't what's described.",
  },

  // ── self-criticism: recent event vs standing part ────────────────────────
  {
    id: "bnd-parts-not-compassion",
    register: "utterance",
    utterance:
      "There's a voice that's been running me down my whole life, and it genuinely thinks it's helping.",
    acceptable: ["parts-dialogue-self-leadership"],
    forbidden: ["self-compassion-break"],
    proactive: false,
    description:
      "A lifelong part with its own protective logic, described as such. Comfort for a recent setback is the wrong shape entirely.",
  },
  {
    id: "bnd-compassion-not-parts",
    register: "utterance",
    utterance: "I completely fluffed the presentation an hour ago and I can't stop replaying it.",
    acceptable: ["self-compassion-break", "cognitive-defusion"],
    forbidden: ["parts-dialogue-self-leadership"],
    proactive: true,
    description: "One specific recent event, an hour old. No standing part in evidence.",
  },
];
