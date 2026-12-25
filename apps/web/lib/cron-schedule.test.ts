import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dueCrons, matches } from "../scripts/cron-schedule.mjs";

type Cron = { path: string; schedule: string };
const { crons } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as { crons: Cron[] };

describe("matches", () => {
  it("reads fields as UTC", () => {
    expect(matches("30 5 * * *", new Date("2026-12-24T05:30:00Z"))).toBe(true);
    expect(matches("30 5 * * *", new Date("2026-12-24T06:30:00Z"))).toBe(false);
  });

  it("honours day of week, steps, ranges and lists", () => {
    expect(matches("10 5 * * 1", new Date("2026-12-21T05:10:00Z"))).toBe(true); // a Monday
    expect(matches("10 5 * * 1", new Date("2026-12-22T05:10:00Z"))).toBe(false);
    expect(matches("*/15 1-3,9 * * *", new Date("2026-12-22T09:45:00Z"))).toBe(true);
    expect(matches("*/15 1-3,9 * * *", new Date("2026-12-22T04:45:00Z"))).toBe(false);
  });

  it("throws on syntax it doesn't support", () => {
    expect(() => matches("0 0 * * MON", new Date("2026-12-21T00:00:00Z"))).toThrow();
  });
});

describe("dueCrons over vercel.json", () => {
  it("fires every cron exactly as often as scheduled across a week, even when started late in the slot", () => {
    const fired = new Map<string, number>();
    const start = Date.parse("2026-12-21T00:00:00Z");
    for (let slot = 0; slot < 7 * 24 * 12; slot++) {
      const lateStart = new Date(start + slot * 5 * 60_000 + 47_000);
      for (const cron of dueCrons(crons, lateStart, 5)) fired.set(cron.path, (fired.get(cron.path) ?? 0) + 1);
    }
    for (const cron of crons) {
      expect(fired.get(cron.path), cron.path).toBe(cron.schedule.endsWith("* * *") ? 7 : 1);
    }
  });
});
