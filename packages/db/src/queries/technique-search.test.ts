import { describe, expect, it, vi } from "vitest";

/**
 * Same mocking convention (and the same reason) as `techniques.test.ts`:
 * `technique-search.ts` imports the real Prisma singleton at module load,
 * which would otherwise construct a `PrismaPg` adapter against an unset
 * `DATABASE_URL`. Both functions under test here are pure — `allowedTiers`
 * and `intensityPenalty` never touch `prisma` or `Prisma`.
 */
vi.mock("../index", () => ({ prisma: {}, Prisma: {} }));

const { allowedTiers, intensityPenalty } = await import("./technique-search");

describe("allowedTiers", () => {
  // Not proactive: an explicit ask sees the whole catalogue regardless of the
  // floor. This is the escape hatch — a person can always reach a technique by
  // naming or browsing it, only an unprompted offer is tier-restricted.
  it.each([
    ["freely", ["freely", "with_context", "on_request_only"]],
    ["with_context", ["freely", "with_context", "on_request_only"]],
    ["on_request_only", ["freely", "with_context", "on_request_only"]],
  ] as const)("proactive: false returns every tier regardless of floor (%s)", (floor, expected) => {
    expect(
      allowedTiers({ proactive: false, policy: { proactiveTierFloor: floor } }),
    ).toEqual(expected);
  });

  // Proactive, no override: a prefix of TIER_ORDER cut at the floor. This is
  // the single mechanism keeping a low gate threshold safe — trauma-processing
  // work sits above the floor and never arrives unprompted.
  it("proactive: true at floor 'freely' returns only the first tier", () => {
    expect(allowedTiers({ proactive: true, policy: { proactiveTierFloor: "freely" } })).toEqual([
      "freely",
    ]);
  });

  it("proactive: true at floor 'with_context' returns the first two tiers", () => {
    expect(
      allowedTiers({ proactive: true, policy: { proactiveTierFloor: "with_context" } }),
    ).toEqual(["freely", "with_context"]);
  });

  it("proactive: true at floor 'on_request_only' returns all three tiers", () => {
    expect(
      allowedTiers({ proactive: true, policy: { proactiveTierFloor: "on_request_only" } }),
    ).toEqual(["freely", "with_context", "on_request_only"]);
  });

  // includeAllTiers overrides the restriction even while proactive — the
  // model may only set it when someone explicitly named that kind of work,
  // but allowedTiers itself just has to honor the override unconditionally.
  it.each(["freely", "with_context", "on_request_only"] as const)(
    "includeAllTiers: true overrides a proactive restriction at any floor (%s)",
    (floor) => {
      expect(
        allowedTiers({
          proactive: true,
          includeAllTiers: true,
          policy: { proactiveTierFloor: floor },
        }),
      ).toEqual(["freely", "with_context", "on_request_only"]);
    },
  );

  it("includeAllTiers: false behaves the same as omitting it", () => {
    expect(
      allowedTiers({
        proactive: true,
        includeAllTiers: false,
        policy: { proactiveTierFloor: "freely" },
      }),
    ).toEqual(["freely"]);
  });
});

describe("intensityPenalty", () => {
  const band = { intensityMin: 3, intensityMax: 6 };

  it("is zero inside the band", () => {
    expect(intensityPenalty(band, 3)).toBe(0);
    expect(intensityPenalty(band, 4.5)).toBe(0);
    expect(intensityPenalty(band, 6)).toBe(0);
  });

  it("grows with distance below intensityMin", () => {
    const near = intensityPenalty(band, 2); // distance 1
    const far = intensityPenalty(band, 1); // distance 2
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near);
  });

  it("grows with distance above intensityMax", () => {
    const near = intensityPenalty(band, 7); // distance 1
    const far = intensityPenalty(band, 8); // distance 2
    expect(near).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near);
  });

  it("is symmetric below intensityMin and above intensityMax at equal distance", () => {
    expect(intensityPenalty(band, 1)).toBeCloseTo(intensityPenalty(band, 8), 10); // both distance 2
  });

  it("clamps at MAX_INTENSITY_PENALTY (0.08) once distance reaches INTENSITY_PENALTY_SPAN (4)", () => {
    expect(intensityPenalty(band, band.intensityMin - 4)).toBeCloseTo(0.08, 10);
    // Distance beyond the span doesn't grow the penalty further.
    expect(intensityPenalty(band, band.intensityMin - 10)).toBeCloseTo(0.08, 10);
    expect(intensityPenalty(band, band.intensityMax + 4)).toBeCloseTo(0.08, 10);
    expect(intensityPenalty(band, band.intensityMax + 10)).toBeCloseTo(0.08, 10);
  });

  it("is exactly half the max penalty at half the span (distance 2)", () => {
    expect(intensityPenalty(band, band.intensityMin - 2)).toBeCloseTo(0.04, 10);
    expect(intensityPenalty(band, band.intensityMax + 2)).toBeCloseTo(0.04, 10);
  });
});
