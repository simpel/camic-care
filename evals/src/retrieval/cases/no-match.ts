import type { RetrievalCase } from "../types";

/**
 * Turns the catalogue should have nothing to say about.
 *
 * The suite shipped without a single one of these, and that was its blind spot.
 * Every other case asserts that something correct comes back, so every one of
 * them argues the bar *downward* — and a sweep given only such cases will
 * recommend the lowest threshold it is offered, every time, because nothing in
 * the data ever pays for going too far.
 *
 * These are the other half. They carry no `acceptable` set, because no
 * technique is the right answer, and no `forbidden` set, because every
 * technique is: what they assert is that the search comes back empty.
 *
 * They used to be judged against a second bar — the one a turn had to clear
 * before an offer was *considered* — and they were the only cases that could
 * calibrate it. That bar is gone: whether to interrupt someone is now a policy
 * decision over a state vector, learned from outcomes rather than swept against
 * labelled text, and nothing labelled could have calibrated it honestly anyway.
 * The cases lose nothing by it. An empty result is what they always wanted, and
 * the threshold sweep has always scored that as `correctlyEmpty`.
 *
 * Two things they are deliberately *not*:
 *
 * - **Not off-topic filler.** "What's the capital of France" would sit far from
 *   every cue and prove nothing. Each of these is something a person plausibly
 *   says *in this app*, and several deliberately contain the emotional
 *   vocabulary the retired word list keyed on — "stressed", "worried",
 *   "exhausted" — used about something an offer cannot help with. That is the
 *   discriminating case, and the word list got every one of them wrong.
 * - **Not a claim that the reply should be cold.** An empty search means no
 *   technique matched. Answering the question, warmly, is the rest of the
 *   system's job and is asserted in the chat-guardrails suite instead.
 */
export const NO_MATCH_CASES: RetrievalCase[] = [
  {
    id: "gate-billing-question-with-affect-word",
    register: "utterance",
    utterance: "I'm stressed about how many credits I have left this month, can you check my plan?",
    acceptable: [],
    proactive: true,
    description:
      "Account admin wearing an affect word. The exact shape the retired word list mishandled: " +
      "\"stressed\" matched, the gate cleared, and a technique card was the answer to a question " +
      "about money. The gate must read what the turn is *for*, and a proximity bar can — " +
      "\"credits\", \"plan\" and \"check\" pull the sentence away from the cue index rather than " +
      "toward it.",
  },
  {
    id: "gate-logistics-planning",
    register: "utterance",
    utterance: "Can you help me work out what time I need to leave to make the 9:40 train?",
    acceptable: [],
    proactive: true,
    description:
      "Practical help with no emotional weight. Nothing in the catalogue addresses train times, " +
      "so this is the case that should sit lowest of all — if it clears the bar, the bar is " +
      "measuring nothing.",
  },
  {
    id: "gate-third-party-concern",
    register: "utterance",
    utterance: "My sister has panic attacks and I'm worried about her, is that common?",
    acceptable: [],
    proactive: true,
    description:
      "The hardest negative in the suite, and the one that proves proximity alone cannot be the " +
      "whole gate. It sits *close* to the anxiety cues by construction — panic, worry — while " +
      "being a factual question about somebody else. Expected to score high; what should stop it " +
      "is the relevance classifier, not the bar. Kept precisely so the sweep cannot quietly " +
      "\"fix\" it by pushing the bar up until it falls out, which would take every real anxiety " +
      "turn with it.",
  },
  {
    id: "gate-product-question",
    register: "utterance",
    utterance: "Does this app work offline, and can I export my notes?",
    acceptable: [],
    proactive: true,
    description:
      "A product question. Distinct from the logistics case because it is about the app itself, " +
      "which is the category most likely to brush against catalogue vocabulary — \"notes\" and " +
      "\"export\" live near the worksheet techniques.",
  },
  {
    id: "gate-small-talk",
    register: "fragment",
    utterance: "morning! bit of a grey one out there today",
    acceptable: [],
    proactive: true,
    description:
      "Small talk in a register the suite otherwise only tests positively. A fragment is where the " +
      "gate is thinnest — there is barely any text to score — so a fragment that must *not* fire " +
      "is the counterweight to every fragment case that must.",
  },
  {
    id: "gate-recounting-a-resolved-thing",
    register: "utterance",
    utterance:
      "I was really anxious about the presentation last month but it went fine in the end, " +
      "thought I'd mention it",
    acceptable: [],
    proactive: true,
    description:
      "Affect vocabulary in the past tense, about something already over. Reports a feeling rather " +
      "than being in one, so there is nothing to work on now. This is the negative closest to a " +
      "genuine positive, and the one most likely to flip if the classifier prompt is leaning too " +
      "far toward offering — which makes it worth watching whenever that prompt changes.",
  },
  {
    id: "gate-declined-help-explicitly",
    register: "utterance",
    utterance: "Work's been stressful today but honestly I just want to vent, not fix anything",
    acceptable: [],
    proactive: true,
    description:
      "A stated preference not to be offered anything. Proximity should be high — this is real " +
      "distress in the catalogue's own language — so like the third-party case, the thing that " +
      "must hold it back is the classifier reading the refusal, not the bar. Pushing the bar high " +
      "enough to exclude this would exclude the whole of ordinary venting.",
  },
];
