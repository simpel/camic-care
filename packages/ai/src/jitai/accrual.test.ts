import { describe, expect, it } from "vitest";
import { accrueReward, proximityDrop, type AccrualObservations } from "./accrual";

/** A decision where we stayed quiet and nothing observable happened. */
function quiet(overrides: Partial<AccrualObservations> = {}): AccrualObservations {
  return {
    action: "none",
    offerOutcome: null,
    sessionCompleted: false,
    preDistress: null,
    postDistress: null,
    vulnerabilityAtDecision: null,
    vulnerabilityAfter: null,
    dosage: 0,
    practisedUnprompted: false,
    ...overrides,
  };
}

const ok = { stateAvailable: true };

describe("accrueReward", () => {
  it("scores the stay-quiet arm", () => {
    const result = accrueReward(quiet(), ok);
    expect(result.status).toBe("mature");
  });

  it("credits practice that happened without an offer", () => {
    // The quiet arm earning reward. If this scored zero the policy would learn
    // that silence is always worthless and offer at every opportunity.
    const unprompted = accrueReward(quiet({ practisedUnprompted: true }), ok);
    const nothing = accrueReward(quiet(), ok);
    if (unprompted.status !== "mature" || nothing.status !== "mature") throw new Error("expected mature");
    expect(unprompted.reward.total).toBeGreaterThan(nothing.reward.total);
  });

  it("refuses to score an offer whose outcome is still unknown", () => {
    // A pending offer this old means the retention sweep has not run. Reading
    // it as "ignored" would put our own job failure into the training data as
    // somebody's disinterest.
    const result = accrueReward(
      quiet({ action: "offer_technique", offerOutcome: "pending" }),
      ok,
    );
    expect(result.status).toBe("void");
    if (result.status !== "void") return;
    expect(result.reason).toContain("unresolved");
  });

  it("refuses to score a decision whose state has been cleared", () => {
    // Without its state vector the decision cannot be re-featurised, so a
    // reward attached to it would have no usable input.
    const result = accrueReward(quiet(), { stateAvailable: false });
    expect(result.status).toBe("void");
    if (result.status !== "void") return;
    expect(result.reason).toContain("retention");
  });

  it("counts the exclusions rather than dropping them", () => {
    // A training set quietly missing a tenth of its decisions is worse than one
    // that says so, which is why `void` is a status and not a deletion.
    const result = accrueReward(quiet(), { stateAvailable: false });
    expect(result.status).toBe("void");
  });

  it("rewards a completed session with measured relief above a bare tap", () => {
    const tapped = accrueReward(
      quiet({ action: "offer_technique", offerOutcome: "started" }),
      ok,
    );
    const worked = accrueReward(
      quiet({
        action: "offer_technique",
        offerOutcome: "started",
        sessionCompleted: true,
        preDistress: 8,
        postDistress: 3,
      }),
      ok,
    );
    if (tapped.status !== "mature" || worked.status !== "mature") throw new Error("expected mature");
    expect(worked.reward.total).toBeGreaterThan(tapped.reward.total);
  });

  it("records relief as unmeasured when the closing reading was declined", () => {
    const result = accrueReward(
      quiet({
        action: "offer_technique",
        offerOutcome: "started",
        sessionCompleted: true,
        preDistress: 7,
        postDistress: null,
      }),
      ok,
    );
    if (result.status !== "mature") throw new Error("expected mature");
    expect(result.reward.unmeasured).toContain("relief");
    expect(result.reward.terms.relief).toBe(0);
  });

  it("charges burden only to the arm that offered", () => {
    const offeredUnderLoad = accrueReward(
      quiet({ action: "offer_generic", offerOutcome: "ignored", dosage: 1 }),
      ok,
    );
    const quietUnderLoad = accrueReward(quiet({ dosage: 1 }), ok);
    if (offeredUnderLoad.status !== "mature" || quietUnderLoad.status !== "mature") {
      throw new Error("expected mature");
    }
    expect(offeredUnderLoad.reward.terms.burden).toBeLessThan(0);
    expect(quietUnderLoad.reward.terms.burden).toBe(0);
  });
});

describe("proximityDrop", () => {
  it("is positive when the conversation moved away from distress", () => {
    expect(
      proximityDrop(quiet({ vulnerabilityAtDecision: 0.6, vulnerabilityAfter: 0.2 })),
    ).toBeCloseTo(0.4, 9);
  });

  it("is negative when it moved toward distress", () => {
    // Kept signed. A decision followed by things getting worse is exactly what
    // the policy needs to be able to see.
    expect(
      proximityDrop(quiet({ vulnerabilityAtDecision: 0.2, vulnerabilityAfter: 0.6 })),
    ).toBeCloseTo(-0.4, 9);
  });

  it("is null when there were no following turns", () => {
    // Someone who closes the tab has no next turn. Scoring that as "no
    // improvement" would make leaving a mildly bad outcome rather than an
    // absence of evidence.
    expect(proximityDrop(quiet({ vulnerabilityAtDecision: 0.6 }))).toBeNull();
  });

  it("is null when the decision's own reading was unmeasured", () => {
    expect(proximityDrop(quiet({ vulnerabilityAfter: 0.2 }))).toBeNull();
  });
});
