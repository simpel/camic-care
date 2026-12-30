import { expect, it } from "vitest";
import { headerFor } from "./header.ts";

const bear = { id: "b", nickname: "Bear" };
const step = { step: "Knock and go", scene: null, teens: [bear] };
const quiet = { patterns: [], learned: [], hasQuestion: false, isNew: false };
const afterSchool = { key: "after_school:b", answer: "yes" as const, teenIds: ["b"] };
const WEDNESDAY = "2026-12-30T15:10:00+01:00";

it("what we ask about comes first, then the time of day, then the step", () => {
  const all = { ...quiet, localTime: WEDNESDAY, due: step, trying: step, patterns: [afterSchool] };
  expect(headerFor(all).title).toBe("You planned a small step with Bear");
  expect(headerFor({ ...all, due: undefined }).title).toBe("Right after school is when it often starts");
  expect(headerFor({ ...all, due: undefined, patterns: [] })).toMatchObject({ title: "Your small step with Bear", text: "Knock and go", picture: expect.stringContaining("/scenes/living-room") as string });
  expect(headerFor(quiet).title).toBe("Nothing to try right now");
});

it("a time of day counts only for a pattern they recognise, where they are, on a school day", () => {
  const title = (localTime: string, pattern: object = {}) => headerFor({ ...quiet, localTime, patterns: [{ ...afterSchool, ...pattern }] }).title;
  expect(title(WEDNESDAY)).toContain("after school");
  for (const other of ["2026-12-30T11:10:00+01:00", "2026-12-26T15:10:00+01:00"]) expect(title(other)).toContain("Nothing");
  expect(title(WEDNESDAY, { answer: null })).toContain("Nothing");
  expect(title(WEDNESDAY, { answer: "partly" })).toContain("Nothing");
});

it("the only advice is what has helped with the same teen", () => {
  const text = (teenIds: string[]) => headerFor({ ...quiet, localTime: WEDNESDAY, patterns: [afterSchool], learned: [{ advice: "Let them start.", teenIds }] }).text;
  expect(text(["b"])).toBe("Let them start.");
  expect(text(["s"])).toBe("You've told me that you recognise this.");
});
