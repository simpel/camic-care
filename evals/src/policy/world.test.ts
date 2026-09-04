import { describe, expect, it } from "vitest";
import { seededRng, streamFor } from "./rng";
import {
  DEFAULT_WORLD,
  drawOutcome,
  expectedWelfare,
  makeMoment,
  makePeople,
  nextDistress,
  optimalAction,
  respond,
  type SimAction,
} from "./world";

/**
 * The world's own tests.
 *
 * These are not tests of the decision layer — they are tests that the *testbed*
 * says what it claims to. A simulator whose oracle is subtly inconsistent with
 * its environment reports a "known-correct answer" that is neither, and every
 * conclusion drawn from it inherits the error silently. So the two properties
 * everything else rests on are pinned here: the oracle integrates exactly the
 * distribution the sampler draws from, and a run is reproducible.
 */

const person = makePeople(DEFAULT_WORLD, (index) => streamFor(1, 0, index))[3]!;

function momentAt(seed: number, distress = 6) {
  return makeMoment({
    person,
    config: DEFAULT_WORLD,
    dayIndex: 1,
    turnIndex: 2,
    distress,
    rng: streamFor(seed, 1, 3, 1, 2),
  });
}

describe("the response model", () => {
  it("integrates to what the sampler draws", () => {
    // The load-bearing property. `expectedWelfare` is what the oracle
    // maximises and `drawOutcome` is what the rollout experiences; if they
    // disagree, the reference point is a reference to a different world and
    // the "% of the optimum captured" figure means nothing.
    const moment = momentAt(11);
    const actions: SimAction[] = [
      { kind: "none" },
      { kind: "generic" },
      ...moment.candidates.map((_, candidateIndex) => ({
        kind: "technique" as const,
        candidateIndex,
      })),
    ];

    for (const action of actions) {
      const dosage = 0.4;
      const analytic = expectedWelfare(respond(person, moment, action, dosage));
      const rng = seededRng(7);
      let total = 0;
      const draws = 40_000;
      for (let i = 0; i < draws; i += 1) {
        total += drawOutcome(person, moment, action, dosage, rng).welfare;
      }
      const sampled = total / draws;
      // Loose but far tighter than any effect the simulator reports: welfare
      // per turn differs between policies by around 0.002, and this pins the
      // two definitions to within a tenth of that.
      expect(Math.abs(sampled - analytic)).toBeLessThan(0.0002);
    }
  });

  it("cannot relieve distress that is not there", () => {
    // The property that stops the world rewarding interruption for its own
    // sake, and the reason `never offer` is a strong baseline rather than a
    // straw man.
    const calm = respond(person, momentAt(12, 0.2), { kind: "generic" }, 0);
    const distressed = respond(person, momentAt(12, 8), { kind: "generic" }, 0);
    expect(calm.reliefIfCompleted).toBeLessThan(distressed.reliefIfCompleted);
    expect(expectedWelfare(calm)).toBeLessThan(expectedWelfare(distressed));
  });

  it("charges more for a second offer than a first", () => {
    const fresh = respond(person, momentAt(13), { kind: "generic" }, 0);
    const loaded = respond(person, momentAt(13), { kind: "generic" }, 1);
    expect(loaded.interruptionCost).toBeGreaterThan(fresh.interruptionCost);
  });
});

describe("optimalAction", () => {
  it("returns the best of the actions available", () => {
    const moment = momentAt(21);
    const best = optimalAction(person, moment, 0.2);
    const candidates: SimAction[] = [
      { kind: "none" },
      { kind: "generic" },
      ...moment.candidates.map((_, candidateIndex) => ({
        kind: "technique" as const,
        candidateIndex,
      })),
    ];
    for (const action of candidates) {
      expect(expectedWelfare(respond(person, moment, action, 0.2))).toBeLessThanOrEqual(
        best.welfare + 1e-12,
      );
    }
  });

  it("stays quiet when nobody is distressed", () => {
    expect(optimalAction(person, momentAt(22, 0.1), 0).action.kind).toBe("none");
  });
});

describe("reproducibility", () => {
  it("generates the same moment from the same position", () => {
    // Common random numbers is the whole basis of the paired comparison: two
    // policies have to meet the same people having the same turns.
    const a = momentAt(31);
    const b = momentAt(31);
    expect(b.turnLengthChars).toBe(a.turnLengthChars);
    expect(b.receptivity).toBeCloseTo(a.receptivity, 12);
    expect(b.candidates.map((c) => c.technique.id)).toEqual(
      a.candidates.map((c) => c.technique.id),
    );
  });

  it("generates a different moment at a different position", () => {
    const a = streamFor(1, 1, 0, 0, 0)();
    const b = streamFor(1, 1, 0, 0, 1)();
    expect(a).not.toBeCloseTo(b, 6);
    // And the two orderings of one path must not collide — a hash that mixed
    // only the low bits would put (0, 1) next to (1, 0).
    expect(streamFor(1, 0, 1)()).not.toBeCloseTo(streamFor(1, 1, 0)(), 6);
  });
});

describe("nextDistress", () => {
  it("falls further when relief actually landed", () => {
    const withRelief = nextDistress({ person, current: 7, reliefPoints: 3, shock: 0 });
    const without = nextDistress({ person, current: 7, reliefPoints: 0, shock: 0 });
    expect(withRelief).toBeLessThan(without);
  });

  it("reverts toward the person's own baseline", () => {
    const high = nextDistress({ person, current: 10, reliefPoints: 0, shock: 0 });
    const low = nextDistress({ person, current: 0, reliefPoints: 0, shock: 0 });
    expect(high).toBeLessThan(10);
    expect(low).toBeGreaterThan(0);
    expect(high).toBeGreaterThan(person.baselineDistress);
    expect(low).toBeLessThan(person.baselineDistress);
  });
});
