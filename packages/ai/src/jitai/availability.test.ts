import { describe, expect, it } from "vitest";
import { checkAvailability, type AvailabilityInput } from "./availability";
import type { PriorDecision } from "./state";

const NOW = new Date("2026-09-03T14:00:00");

/** An ordinary eligible turn — every case below is one deviation from this. */
function input(overrides: Partial<AvailabilityInput> = {}): AvailabilityInput {
  return {
    isSessionThread: false,
    isUserTurn: true,
    alreadyDecided: false,
    crisisSignal: false,
    canUseLlm: true,
    optedOut: false,
    config: { maxOffersPerDay: 2, minTurnsBetweenOffers: 3 },
    priorDecisions: [],
    now: NOW,
    ...overrides,
  };
}

function offer(createdAt: Date): PriorDecision {
  return {
    createdAt,
    threadId: "t",
    action: "offer_technique",
    vetoed: false,
    state: null,
    offerOutcome: "pending",
  };
}

function quiet(createdAt: Date = NOW): PriorDecision {
  return {
    createdAt,
    threadId: "t",
    action: "none",
    vetoed: false,
    state: null,
    offerOutcome: null,
  };
}

/** A draw the appropriateness check blocked. Delivered nothing — its `action`
 * is `none`, exactly as `recordDecision` stores it — but it cost a credited
 * model call and spent a slot. */
function vetoed(createdAt: Date = NOW): PriorDecision {
  return {
    createdAt,
    threadId: "t",
    action: "none",
    vetoed: true,
    state: null,
    offerOutcome: null,
  };
}

describe("checkAvailability", () => {
  it("allows an ordinary turn", () => {
    expect(checkAvailability(input())).toEqual({ available: true });
  });

  it("never decides inside a session thread", () => {
    // A session *is* the intervention. Offering another one mid-exercise is not
    // a decision worth having, and the thread has no way to render a card.
    expect(checkAvailability(input({ isSessionThread: true }))).toEqual({
      available: false,
      reason: "session_thread",
    });
  });

  it("lets a crisis turn through to the crisis path untouched", () => {
    // Absolute rather than a feature. A policy that could learn to offer a
    // breathing exercise instead of a hotline is a policy with the wrong
    // action space, and no coefficient should be able to express that.
    expect(checkAvailability(input({ crisisSignal: true }))).toEqual({
      available: false,
      reason: "crisis",
    });
  });

  it("puts crisis ahead of every budget consideration", () => {
    // Ordering matters: a crisis turn must not be reported as "budget spent",
    // both because the reason would be wrong and because a spent budget would
    // then hide crisis turns from the counts entirely.
    const result = checkAvailability(
      input({
        crisisSignal: true,
        priorDecisions: [offer(NOW), offer(NOW)],
      }),
    );
    expect(result).toEqual({ available: false, reason: "crisis" });
  });

  it("does not decide for someone who cannot spend credits", () => {
    // Offering a session they cannot open would be worse than silence.
    expect(checkAvailability(input({ canUseLlm: false }))).toEqual({
      available: false,
      reason: "no_credits",
    });
  });

  it("respects an opt-out", () => {
    expect(checkAvailability(input({ optedOut: true }))).toEqual({
      available: false,
      reason: "opted_out",
    });
  });

  it("fails closed when the config cannot be read", () => {
    // Guessing a limit would either offer on no evidence or silently disable
    // the feature. One skipped turn is cheaper than either.
    expect(checkAvailability(input({ config: null }))).toEqual({
      available: false,
      reason: "policy_unavailable",
    });
  });

  it("refuses a turn that has already been decided", () => {
    // Two actions and two propensities against one outcome would corrupt every
    // estimate that row takes part in.
    expect(checkAvailability(input({ alreadyDecided: true }))).toEqual({
      available: false,
      reason: "duplicate_turn",
    });
  });

  it("stops at the daily budget", () => {
    // The cost bound, and the only thing between an uninformative prior and
    // interrupting someone constantly.
    const spent = checkAvailability(
      input({
        priorDecisions: [
          offer(new Date("2026-09-03T09:00:00")),
          offer(new Date("2026-09-03T11:00:00")),
        ],
      }),
    );
    expect(spent).toEqual({ available: false, reason: "dosage_ceiling" });
  });

  it("counts yesterday's offers against yesterday", () => {
    // Newest first, as the history read returns them: today's quiet turns,
    // then yesterday's two offers. Neither the budget nor the spacing should
    // carry across the day boundary.
    const result = checkAvailability(
      input({
        priorDecisions: [
          ...Array.from({ length: 5 }, () => quiet()),
          offer(new Date("2026-09-02T11:00:00")),
          offer(new Date("2026-09-02T09:00:00")),
        ],
      }),
    );
    expect(result).toEqual({ available: true });
  });

  it("does not open today inside yesterday's cooldown", () => {
    // The last thing that happened yesterday was an offer, and this is the
    // first turn today. Counting "turns since" across a sleep gap would put
    // them in a cooldown on arrival, which is not what spacing is for.
    const result = checkAvailability(
      input({ priorDecisions: [offer(new Date("2026-09-02T22:00:00"))] }),
    );
    expect(result).toEqual({ available: true });
  });

  it("enforces spacing between offers", () => {
    // So a day's budget cannot be spent in three consecutive turns.
    const tooSoon = checkAvailability(
      input({ priorDecisions: [quiet(), offer(new Date("2026-09-03T13:00:00"))] }),
    );
    expect(tooSoon).toEqual({ available: false, reason: "cooldown" });
  });

  it("allows an offer once enough turns have passed", () => {
    const result = checkAvailability(
      input({
        priorDecisions: [
          quiet(),
          quiet(),
          quiet(),
          offer(new Date("2026-09-03T10:00:00")),
        ],
      }),
    );
    expect(result).toEqual({ available: true });
  });

  it("reports the budget before the spacing when both are exceeded", () => {
    // Both are true right after a second offer. The budget is the more useful
    // answer: spacing clears on its own in a few turns, a spent budget does
    // not clear until tomorrow.
    const result = checkAvailability(
      input({
        priorDecisions: [
          offer(new Date("2026-09-03T13:50:00")),
          offer(new Date("2026-09-03T13:00:00")),
        ],
      }),
    );
    expect(result).toEqual({ available: false, reason: "dosage_ceiling" });
  });

  it("charges a vetoed draw to the day's budget", () => {
    // A blocked draw delivered nothing, so its stored action is `none` — but it
    // reached the appropriateness check and paid for a model call. If it were
    // free here, paid calls per person per day would be bounded by traffic
    // rather than by `maxOffersPerDay`, which is the only cost argument for
    // running the check after the draw at all.
    const spent = checkAvailability(
      input({
        priorDecisions: [
          quiet(),
          quiet(),
          quiet(),
          vetoed(new Date("2026-09-03T12:00:00")),
          vetoed(new Date("2026-09-03T10:00:00")),
        ],
      }),
    );
    expect(spent).toEqual({ available: false, reason: "dosage_ceiling" });
  });

  it("paces a vetoed draw like a delivered one", () => {
    const tooSoon = checkAvailability(
      input({ priorDecisions: [quiet(), vetoed(new Date("2026-09-03T13:00:00"))] }),
    );
    expect(tooSoon).toEqual({ available: false, reason: "cooldown" });
  });

  it("says nothing about whether the moment is worth acting on", () => {
    // The point of the split. Relevance is a feature the policy weighs, not a
    // predicate — making it a hard cut is what stopped the predecessor from
    // ever observing what lay below its own bar.
    const noSignalAtAll = checkAvailability(input());
    expect(noSignalAtAll).toEqual({ available: true });
  });
});
