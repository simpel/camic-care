import { describe, expect, it } from "vitest";
import {
  assembleState,
  slotsSpentToday,
  turnsSinceLastSlot,
  UNMEASURED,
  type AssembleStateInput,
  type PriorDecision,
} from "./state";

const NOW = new Date("2026-09-03T14:00:00.000Z");
const THREAD = "thread-1";

function decision(overrides: Partial<PriorDecision> = {}): PriorDecision {
  return {
    createdAt: NOW,
    threadId: THREAD,
    action: "none",
    vetoed: false,
    state: null,
    offerOutcome: null,
    ...overrides,
  };
}

function input(overrides: Partial<AssembleStateInput> = {}): AssembleStateInput {
  return {
    proximity: { vulnerability: 0.4, opportunity: null },
    topScore: 0.5,
    candidateCount: 3,
    turnLength: 120,
    turnsInTopic: 4,
    intakeOpen: false,
    priorDecisions: [],
    threadId: THREAD,
    topicBoundaryAt: null,
    dosageHalfLifeTurns: 12,
    maxOffersPerDay: 2,
    now: NOW,
    ...overrides,
  };
}

describe("assembleState", () => {
  it("distinguishes an unmeasured proximity from a low one", () => {
    // The distinction the whole feature rests on. Zero on a cosine scale is a
    // claim — "maximally irrelevant" — and substituting it for an absent
    // reading is the failure this repo documents as its worst: during a provider
    // outage every turn would score zero and nothing would ever be offered.
    const missing = assembleState(input({ proximity: { vulnerability: null, opportunity: null } }));
    expect(missing.vulnerability).toBe(UNMEASURED);
    expect(missing.vulnerability).not.toBe(0);

    const low = assembleState(input({ proximity: { vulnerability: 0, opportunity: null } }));
    expect(low.vulnerability).toBe(0);
  });

  it("reports opportunity as unmeasured while no such cues exist", () => {
    // The honest reading of an index that has none — not a claim that no
    // opportunity is present.
    expect(assembleState(input()).opportunity).toBe(UNMEASURED);
  });

  it("takes the window peak across prior turns and this one", () => {
    const state = assembleState(
      input({
        proximity: { vulnerability: 0.3, opportunity: null },
        priorDecisions: [
          decision({ state: { vulnerability: 0.7 } }),
          decision({ state: { vulnerability: 0.2 } }),
        ],
      }),
    );
    expect(state.vulnerabilityPeak).toBeCloseTo(0.7, 9);
  });

  it("scopes the window to the current topic", () => {
    // A topic boundary means the subject changed; carrying the previous
    // topic's peak across it would describe a conversation that already ended.
    const boundary = new Date("2026-09-03T13:00:00.000Z");
    const state = assembleState(
      input({
        proximity: { vulnerability: 0.3, opportunity: null },
        topicBoundaryAt: boundary,
        priorDecisions: [
          decision({ createdAt: new Date("2026-09-03T13:30:00.000Z"), state: { vulnerability: 0.4 } }),
          decision({ createdAt: new Date("2026-09-03T12:00:00.000Z"), state: { vulnerability: 0.9 } }),
        ],
      }),
    );
    expect(state.vulnerabilityPeak).toBeCloseTo(0.4, 9);
  });

  it("ignores decisions from other threads in the window", () => {
    const state = assembleState(
      input({
        proximity: { vulnerability: 0.2, opportunity: null },
        priorDecisions: [decision({ threadId: "other", state: { vulnerability: 0.95 } })],
      }),
    );
    expect(state.vulnerabilityPeak).toBeCloseTo(0.2, 9);
  });

  it("tolerates a stored state of a different shape", () => {
    // A row written by a build with a different spec must not throw on a hot
    // path — the version stamp is what protects against mixing shapes, not a
    // parse failure mid-turn.
    const state = assembleState(
      input({
        priorDecisions: [
          decision({ state: { somethingElse: 1 } }),
          decision({ state: "not an object" }),
          decision({ state: null }),
        ],
      }),
    );
    expect(Number.isFinite(state.vulnerabilityPeak)).toBe(true);
  });

  it("puts hour-of-day on a circle", () => {
    // A linear "hour" feature would treat 23:00 and 01:00 as maximally far
    // apart, so a model could never express "late at night" without a
    // discontinuity at midnight.
    const lateEvening = assembleState(input({ now: new Date("2026-09-03T23:30:00") }));
    const earlyMorning = assembleState(input({ now: new Date("2026-09-04T00:30:00") }));
    const distance = Math.hypot(
      lateEvening.hourSin - earlyMorning.hourSin,
      lateEvening.hourCos - earlyMorning.hourCos,
    );
    // An hour apart on a 24-hour circle is a small chord, nowhere near the
    // diameter a linear encoding would give.
    expect(distance).toBeLessThan(0.3);
  });

  it("decays dosage so an old burst weighs less than a recent one", () => {
    // Habituation recovers. A burst last week should not read as a burst now,
    // or the system would keep backing off from someone who has re-engaged.
    const recent = assembleState(
      input({
        priorDecisions: [
          decision({ action: "offer_technique" }),
          decision({ action: "offer_technique" }),
        ],
      }),
    );
    const older = assembleState(
      input({
        priorDecisions: [
          ...Array.from({ length: 20 }, () => decision()),
          decision({ action: "offer_technique" }),
          decision({ action: "offer_technique" }),
        ],
      }),
    );
    expect(recent.dosage).toBeGreaterThan(older.dosage);
  });

  it("keeps dosage inside 0-1 however many offers there have been", () => {
    const state = assembleState(
      input({
        maxOffersPerDay: 2,
        priorDecisions: Array.from({ length: 30 }, () => decision({ action: "offer_generic" })),
      }),
    );
    expect(state.dosage).toBeGreaterThan(0);
    expect(state.dosage).toBeLessThanOrEqual(1);
  });

  it("treats a never-offered person as unmeasured, not as a 0% accepter", () => {
    // A new account is not someone who refuses everything, and the difference
    // matters most on exactly the turns where there is least else to go on.
    expect(assembleState(input()).acceptRate).toBe(UNMEASURED);
  });

  it("excludes pending offers from the accept rate", () => {
    // A pending offer is a question nobody has answered yet. Counting it as a
    // refusal would make someone look less receptive the more recently they
    // were offered something.
    const state = assembleState(
      input({
        priorDecisions: [
          decision({ action: "offer_technique", offerOutcome: "pending" }),
          decision({ action: "offer_technique", offerOutcome: "started" }),
          decision({ action: "offer_technique", offerOutcome: "dismissed" }),
        ],
      }),
    );
    expect(state.acceptRate).toBeCloseTo(0.5, 9);
  });

  it("counts a general session as an acceptance", () => {
    const state = assembleState(
      input({
        priorDecisions: [decision({ action: "offer_generic", offerOutcome: "started_generic" })],
      }),
    );
    expect(state.acceptRate).toBeCloseTo(1, 9);
  });

  it("normalises every feature it can into 0-1", () => {
    const state = assembleState(
      input({ turnLength: 99999, turnsInTopic: 500, candidateCount: 99 }),
    );
    expect(state.turnLength).toBeLessThanOrEqual(1);
    expect(state.turnsInTopic).toBeLessThanOrEqual(1);
    expect(state.candidateCount).toBeLessThanOrEqual(1);
    expect(state.turnsSinceOffer).toBeLessThanOrEqual(1);
  });
});

describe("a veto counts against the budget but not against the person", () => {
  it("spends a slot without adding to dosage", () => {
    // The two predicates diverge by exactly a veto, and both directions matter.
    // The budget is about what the system spent; `dosage` and `turnsSinceOffer`
    // are features describing what the person experienced, and a blocked draw
    // delivered nothing to experience.
    const history = [decision({ vetoed: true, createdAt: NOW })];
    expect(slotsSpentToday(history, NOW)).toBe(1);
    expect(turnsSinceLastSlot(history)).toBe(0);

    const state = assembleState(input({ priorDecisions: history }));
    expect(state.dosage).toBe(0);
    expect(state.turnsSinceOffer).toBe(1);
  });
});

describe("slotsSpentToday", () => {
  it("counts only offers since local midnight", () => {
    const yesterday = new Date("2026-09-02T23:00:00");
    const thisMorning = new Date("2026-09-03T09:00:00");
    const count = slotsSpentToday(
      [
        decision({ action: "offer_technique", createdAt: thisMorning }),
        decision({ action: "offer_generic", createdAt: thisMorning }),
        decision({ action: "offer_technique", createdAt: yesterday }),
        decision({ action: "none", createdAt: thisMorning }),
      ],
      new Date("2026-09-03T14:00:00"),
    );
    expect(count).toBe(2);
  });
});

describe("turnsSinceLastSlot", () => {
  it("is infinite when nothing has ever been offered", () => {
    // Not zero, and not a large sentinel: a person who has never been offered
    // anything is not one who was just offered something.
    expect(turnsSinceLastSlot([decision(), decision()])).toBe(Number.POSITIVE_INFINITY);
  });

  it("counts back to the most recent offer", () => {
    expect(
      turnsSinceLastSlot([decision(), decision(), decision({ action: "offer_technique" })]),
    ).toBe(2);
  });
});
