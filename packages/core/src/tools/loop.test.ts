import { prisma } from "@camic/db";
import { beforeEach, describe, expect, it } from "vitest";
import type { Caller } from "../tool.ts";
import { callTool } from "./index.ts";

// No AI here: they haven't agreed to it, so every chat runs on its fixed texts.
const caller: Caller = { profileId: "loop-test", role: "parent", market: "GB", channel: "app", aiAgreed: false };
const other: Caller = { ...caller, profileId: "loop-test-other" };
const DAY = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  for (const { profileId: id } of [caller, other]) {
    await prisma.user.deleteMany({ where: { id } });
    await prisma.user.create({ data: { id, name: "", email: `${id}@core.example.com`, profile: { create: { role: "parent" } } } });
  }
});

/** The one thing a tool answers with. */
async function use<T = { id: string }>(name: string, input: object = {}, as = caller): Promise<T> {
  const result = await callTool(name, input, as);
  if (result.status !== "ok") throw new Error("Expected the tool to run.");
  return Object.values(result.data).at(0) as T;
}
const cards = async () => {
  const result = await callTool("home_get", {}, caller);
  return result.status === "ok" ? (result.data.cards as { about: string; id: string; label: string }[]) : [];
};

type Chat = { id: string; status: string; turns: { index: number }[] };
async function talk(chat: Chat, answers: string[]): Promise<Chat> {
  for (const answer of answers) chat = await use<Chat>("chats_answer", { chatId: chat.id, index: chat.turns.length - 1, answer });
  return chat;
}

const teen = (nickname: string, as = caller) => use("teens_add", { nickname }, as);
const moment = (teenIds: string[] = []) => use("moments_add", { title: "One", whatHappened: "Something small", happenedOn: "2026-12-20", teenIds });
const age = (id: string, days: number) => prisma.moment.update({ where: { id }, data: { step: "Knock and go", createdAt: new Date(Date.now() - days * DAY) } });

describe("teens", () => {
  it("get a colour each, and leave theirs to the next when removed", async () => {
    const [first] = [await teen("Bear"), await teen("Sparrow")];
    await use("teens_remove", { teenId: first.id });
    await teen("Moss");
    expect(await use("teens_list")).toMatchObject([{ nickname: "Sparrow", color: 1 }, { nickname: "Moss", color: 0 }]);
  });

  it("take what is only about them along when removed", async () => {
    const [bear, sparrow] = [await teen("Bear"), await teen("Sparrow")];
    await moment([bear.id]);
    const [shared, untagged] = [await moment([bear.id, sparrow.id]), await moment()];
    await use("teens_remove", { teenId: bear.id });
    const left = await use<{ id: string; teenIds: string[] }[]>("moments_list");
    expect(left.map((m) => m.id).sort()).toEqual([shared.id, untagged.id].sort());
    expect(left.find((m) => m.id === shared.id)!.teenIds).toEqual([sparrow.id]);
  });

  it("belong to one parent", async () => {
    const theirs = await teen("Bear", other);
    for (const [name, input] of [
      ["teens_update", { teenId: theirs.id, nickname: "Mine" }],
      ["teens_remove", { teenId: theirs.id }],
      ["goals_create", { title: "Listen", teenIds: [theirs.id] }],
      ["chats_start", { whatHappened: "A door", happenedOn: "2026-12-20", teenIds: [theirs.id] }],
    ] as const)
      await expect(callTool(name, input, caller), name).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("after a moment", () => {
  it("home shows the step, then asks how it went, and stops once it is told", async () => {
    const { id } = await moment();
    await age(id, 1);
    expect(await cards()).toMatchObject([{ about: "moment", id, label: "Your step this week" }]);
    await age(id, 4);
    expect(await cards()).toMatchObject([{ about: "moment", id, label: "How did this go?" }]);

    const chat = await use<Chat>("chats_follow_up", { about: "moment", id });
    expect(await cards()).toMatchObject([{ about: "chat", id: chat.id }]);
    expect((await use<Chat>("chats_follow_up", { about: "moment", id })).id).toBe(chat.id);

    expect((await talk(chat, ["It's been harder", "We keep arguing about it"])).status).toBe("done");
    expect(await cards()).toEqual([]);
    expect(await use("moments_list")).toMatchObject([{ followUp: { happened: "It's been harder", lead: "hardest", note: "We keep arguing about it" }, chatIds: [chat.id] }]);
  });

  it("nobody is asked about it again when that chat ended with help", async () => {
    const { id } = await moment();
    await age(id, 4);
    const chat = await use<Chat>("chats_follow_up", { about: "moment", id });
    expect(await callTool("chats_answer", { chatId: chat.id, index: 0, answer: "she said she wants to kill herself" }, caller)).toMatchObject({ status: "help" });
    expect(await callTool("home_get", {}, caller)).toMatchObject({ data: { paused: true, cards: [] } });
    for (const crisis of await prisma.crisis.findMany({ where: { profileId: caller.profileId } })) await callTool("crisis_close", { id: crisis.id }, caller);
    expect(await cards()).toEqual([]);
  });
});

describe("a goal", () => {
  it.each([
    ["Keep it going", [{ done: false, followUp: { happened: "It was calmer than usual", lead: "helped", note: "I kept it short" } }]],
    ["It's finished for now", []],
  ])("is talked through once it is ticked off: %s", async (keep, left) => {
    const { id } = await use("goals_create", { title: "Wait until after dinner" });
    await expect(callTool("chats_follow_up", { about: "goal", id }, caller)).rejects.toMatchObject({ code: "not_found" });
    await use("goals_tick", { goalId: id, done: true });
    expect(await cards()).toMatchObject([{ about: "goal", id }]);
    await talk(await use<Chat>("chats_follow_up", { about: "goal", id }), ["It was calmer than usual", "I kept it short", keep]);
    expect(await cards()).toEqual([]);
    expect(await use("goals_list")).toMatchObject(left);
  });
});

it("nobody else's moment or goal can be followed up", async () => {
  const mine = await moment();
  const goal = await use("goals_create", { title: "Listen" });
  await use("goals_tick", { goalId: goal.id, done: true });
  await expect(callTool("chats_follow_up", { about: "moment", id: mine.id }, other)).rejects.toMatchObject({ code: "not_found" });
  await expect(callTool("chats_follow_up", { about: "goal", id: goal.id }, other)).rejects.toMatchObject({ code: "not_found" });
  await expect(callTool("goals_tick", { goalId: goal.id, done: false }, other)).rejects.toMatchObject({ code: "not_found" });
});
