import { prisma } from "@camic/db";
import { beforeEach, expect, it, vi } from "vitest";
import { NoAnswer, ask } from "./ai/ask.ts";
import { WORN_OUT } from "./chat/scripts/event.ts";
import type { Caller } from "./tool.ts";
import { callTool } from "./tools/index.ts";

vi.mock(import("./ai/ask.ts"), async (original) => ({ ...(await original()), ask: vi.fn() }));

const profileId = "patterns-test";
const caller: Caller = { profileId, role: "parent", market: "GB", channel: "app", aiAgreed: true };
const day = (ago: number) => new Date(Date.now() - ago * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: profileId } });
  await prisma.user.create({ data: { id: profileId, name: "", email: `${profileId}@core.example.com`, profile: { create: { role: "parent" } } } });
  vi.mocked(ask).mockReset();
  vi.mocked(ask).mockImplementation(async ({ schema }) => schema.parse({ situations: ["after_school"], reasons: ["worn_out"] }));
});

const add = (teenIds: string[] = [], as = caller) => callTool("moments_add", { title: "A door", whatHappened: "Bear slammed the door", happenedOn: day(2), teenIds }, as);
const patterns = async () => {
  const result = await callTool("patterns_list", {}, caller);
  return result.status === "ok" ? (result.data.patterns as { key: string; text: string; answer: string | null }[]) : [];
};
const teen = (nickname: string) => prisma.teen.create({ data: { profileId, nickname, color: 0 } });
const rated = (strength: number, ago: number) => prisma.moment.create({ data: { profileId, title: "One", whatHappened: "Two", happenedOn: new Date(day(ago)), strength } });

it("counts three as a pattern, says how few that is, and keeps teens apart", async () => {
  const [bear, sparrow] = [await teen("Bear"), await teen("Sparrow")];
  await add([bear.id]);
  await add([bear.id]);
  await add([sparrow.id]);
  expect(await patterns()).toEqual([]);
  await add([bear.id, sparrow.id]);
  expect(await patterns()).toEqual([
    { key: `after_school:${bear.id}`, title: "It often starts right after school", text: "3 of 3 moments about Bear began when school had just ended. Three is few, so it may be chance.", teenIds: [bear.id], picture: "http://localhost:3900/pictures/things/bag", answer: null, momentIds: expect.any(Array) as string[] },
  ]);
  expect(JSON.stringify(vi.mocked(ask).mock.calls.map(([{ data }]) => data))).not.toContain("Bear");
  expect(await callTool("home_get", {}, caller)).toMatchObject({ data: { patterns: [{ key: `after_school:${bear.id}` }], moments: [], lookingFor: null } });
});

it("a no makes it go away until there is clearly more to it", async () => {
  for (let i = 0; i < 3; i++) await add();
  await callTool("patterns_answer", { key: "after_school:", answer: "partly" }, caller);
  expect(await patterns()).toMatchObject([{ answer: "partly" }]);
  await callTool("patterns_answer", { key: "after_school:", answer: "no" }, caller);
  for (let i = 0; i < 2; i++) await add();
  expect(await patterns()).toEqual([]);
  await add();
  expect(await patterns()).toMatchObject([{ answer: null, text: "6 of 6 moments began when school had just ended." }]);
});

it("a moment the AI couldn't sort is saved anyway, and sorted with the next one", async () => {
  vi.mocked(ask).mockRejectedValueOnce(new NoAnswer("slow"));
  expect(await add()).toMatchObject({ status: "ok" });
  await add();
  expect(await prisma.moment.count({ where: { profileId, sortedAt: null } })).toBe(0);
});

it("gathers what the parent has found underneath, once there are three", async () => {
  const found = (otherAngle: string, reasons: string[]) => prisma.moment.create({ data: { profileId, title: "One", whatHappened: "Two", happenedOn: new Date(day(2)), otherAngle, reasons } });
  await found(WORN_OUT, []);
  await found("She had slept badly", ["worn_out"]);
  expect(await callTool("patterns_list", {}, caller)).toMatchObject({ data: { underneath: [] } });
  await found("A friend had left her out", ["friends"]);
  expect(await callTool("patterns_list", {}, caller)).toMatchObject({ data: { underneath: [{ count: 3, reasons: [{ title: "They were worn out", count: 2 }, { title: "Something with a friend", count: 1 }] }] } });
});

it("nothing is sorted by AI for someone who hasn't agreed", async () => {
  await add([], { ...caller, aiAgreed: false });
  expect(ask).not.toHaveBeenCalled();
});

it.each([
  ["less strong", [2, 2, 1], [0, 0, 1], "2 of 3 earlier moments felt very strong to you. In the last three weeks, 0 of 3 did."],
  ["stronger", [0, 0, 1], [2, 2, 1], "0 of 3 earlier moments felt very strong to you. In the last three weeks, 2 of 3 did."],
])("sees that it feels %s, without AI", async (how, before, recent, text) => {
  for (const strength of before) await rated(strength, 40);
  expect(await patterns()).toEqual([]);
  for (const strength of recent) await rated(strength, 5);
  expect(await patterns()).toMatchObject([{ title: `It feels ${how} than it did`, text: expect.stringContaining(text) as string }]);
});
