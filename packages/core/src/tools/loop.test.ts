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
type Home = { paused: boolean; header: { title: string; text: string; picture: string } | null; question: { about: string; id: string } | null; step: { momentId: string } | null; laters: { id: string; title: string; chatId: string | null }[]; lookingFor: object | null; remindAt: string | null };
const home = async () => {
  const result = await callTool("home_get", {}, caller);
  if (result.status !== "ok") throw new Error("Expected home to open.");
  return result.data as Home;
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
    expect(await home()).toMatchObject({ header: { title: "Your small step", text: "Knock and go" }, step: { momentId: id }, question: null });
    await age(id, 4);
    expect(await home()).toMatchObject({ step: null, question: { about: "moment", id } });

    const chat = await use<Chat>("chats_follow_up", { about: "moment", id });
    expect(await home()).toMatchObject({ step: null, question: null });
    expect((await use<Chat>("chats_follow_up", { about: "moment", id })).id).toBe(chat.id);

    expect((await talk(chat, ["It's been harder", "We keep arguing about it"])).status).toBe("done");
    expect(await home()).toMatchObject({ step: null, question: null });
    expect(await use("moments_list")).toMatchObject([{ followUp: { happened: "It's been harder", lead: "hardest", note: "We keep arguing about it" }, chatIds: [chat.id] }]);
  });

  it("nobody is asked about it again when that chat ended with help", async () => {
    const { id } = await moment();
    await age(id, 4);
    const chat = await use<Chat>("chats_follow_up", { about: "moment", id });
    expect(await callTool("chats_answer", { chatId: chat.id, index: 0, answer: "she said she wants to kill herself" }, caller)).toMatchObject({ status: "help" });
    expect(await callTool("home_get", {}, caller)).toMatchObject({ data: { paused: true, header: null, question: null } });
    for (const crisis of await prisma.crisis.findMany({ where: { profileId: caller.profileId } })) await callTool("crisis_close", { id: crisis.id }, caller);
    expect(await home()).toMatchObject({ step: null, question: null });
  });
});

it("a parent who hasn't got to their step is asked again later", async () => {
  const { id } = await moment();
  await age(id, 4);
  await expect(callTool("moments_ask_later", { momentId: id }, other)).rejects.toMatchObject({ code: "not_found" });
  await use("moments_ask_later", { momentId: id });
  expect(await home()).toMatchObject({ step: { momentId: id }, question: null });
  await prisma.moment.update({ where: { id }, data: { askAt: new Date() } });
  expect(await home()).toMatchObject({ step: null, question: { id } });
});

type Offering = Chat & { teenIds: string[]; offer: { laterId: string; title: string; whatHappened: string } | null; leadsTo: string | null };
const open = (kind: string, laterId?: string) => use<Offering>("chats_open", { kind, laterId });

describe("the reminder", () => {
  const made = async (id: string) => (await prisma.moment.findUniqueOrThrow({ where: { id } })).createdAt.getTime();

  it("is for the first question to come, and not for one they already see", async () => {
    expect((await home()).remindAt).toBeNull();
    const [first, second] = [await moment(), await moment()];
    await age(first.id, 2);
    await age(second.id, 1);
    expect(Date.parse((await home()).remindAt!)).toBe((await made(first.id)) + 3 * DAY);
    await age(first.id, 4);
    expect(Date.parse((await home()).remindAt!)).toBe((await made(second.id)) + 3 * DAY);
  });

  it("is not planned for a question that will be gone by then", async () => {
    const { id } = await moment();
    await age(id, 29);
    await use("moments_ask_later", { momentId: id });
    expect((await home()).remindAt).toBeNull();
  });

  it("comes for looking back, when no step is waiting", async () => {
    const ids = [(await moment()).id, (await moment()).id, (await moment()).id];
    expect(Date.parse((await home()).remindAt!)).toBe((await made(ids[0]!)) + 28 * DAY);
  });

  it("is not planned while a crisis is open", async () => {
    await age((await moment()).id, 1);
    await callTool("chats_start", { whatHappened: "she said she wants to kill herself", happenedOn: "2026-12-20" }, caller);
    expect(await home()).toMatchObject({ paused: true, remindAt: null });
  });
});

describe("the open start", () => {
  it("offers what they told a chat of its own, and keeps it on Home until they take it", async () => {
    const bear = await teen("Bear");
    await teen("Sparrow");
    const chat = (await talk(await open("talk"), ["Something that happened", "Bear", "The door slammed again"])) as Offering;
    expect(chat).toMatchObject({ status: "done", teenIds: [bear.id], offer: { title: "The door slammed again", whatHappened: "The door slammed again" } });
    expect((await home()).laters).toMatchObject([{ chatId: chat.id }]);

    await use("chats_start", { ...chat.offer, happenedOn: "2026-12-28", teenIds: chat.teenIds });
    expect((await home()).laters).toEqual([]);
    expect(await use("chats_get", { chatId: chat.id })).toMatchObject({ offer: null });
  });

  it("comes back to something they mentioned, which stays until they have told about it", async () => {
    const { id: chatId } = await open("lookBack");
    const { id } = await prisma.later.create({ data: { profileId: caller.profileId, chatId, title: "Fighting since summer" } });
    await expect(callTool("chats_open", { kind: "talk", laterId: id }, other)).rejects.toMatchObject({ code: "not_found" });
    const chat = await open("talk", id);
    expect(chat.turns).toMatchObject([{ lines: [expect.stringContaining("Fighting since summer"), expect.anything()] }]);
    expect((await home()).laters).toMatchObject([{ id, chatId: null }]);
    await talk(chat, ["We argue about dinner"]);
    expect((await home()).laters).toMatchObject([{ title: "We argue about dinner", chatId: chat.id }]);
  });

  it("is not saved when it was left without a word", async () => {
    await open("talk");
    expect(await home()).toMatchObject({ question: null });
    await open("talk");
    expect(await prisma.chat.count({ where: { profileId: caller.profileId } })).toBe(1);
  });
});

describe("a goal chat", () => {
  it("saves the goal, how close they are and the first step", async () => {
    const chat = (await talk(await open("newGoal"), ["Wait before I ask", "4", "I do it once this week"])) as Offering;
    expect(chat).toMatchObject({ status: "done", leadsTo: "goals" });
    expect(await use("goals_list")).toMatchObject([{ title: "Wait before I ask", step: "I do it once this week", ratings: [{ value: 4 }] }]);
  });
});

it("home asks to look back after four weeks, and not again right after", async () => {
  for (let i = 0; i < 3; i++) {
    const { id } = await moment();
    await prisma.moment.update({ where: { id }, data: { createdAt: new Date(Date.now() - 29 * DAY) } });
  }
  expect(await home()).toMatchObject({ question: { about: "look_back" } });
  expect((await talk(await open("lookBack"), ["No, it still feels hard", "Nothing yet"])).status).toBe("done");
  expect(await home()).toMatchObject({ question: null });
});

it("two moments with the same thing helping become advice with a source, which can be made a goal", async () => {
  for (const title of ["First", "Second"]) {
    const { id } = await use("moments_add", { title, whatHappened: "A door", happenedOn: "2026-12-20" });
    expect(await use("learned_list")).toEqual([]);
    await prisma.followUp.create({ data: { profileId: caller.profileId, momentId: id, happened: "It's been calmer", lead: "helped", note: "I took my time" } });
  }
  const [learned] = await use<{ key: string; advice: string; why: object; isGoal: boolean }[]>("learned_list");
  expect(learned).toMatchObject({ key: "waited", isGoal: false, why: { url: expect.stringContaining("https://") } });
  await use("goals_create", { title: learned!.advice });
  expect(await use("learned_list")).toMatchObject([{ isGoal: true }]);
});

it("how Camic talks is kept, and more questions gives the long chat", async () => {
  await callTool("profile_update", { questions: "more", hopes: ["understand"], hopeNote: "Mornings" }, caller);
  const saved = await callTool("profile_update", { tone: "direct" }, caller);
  expect(saved).toMatchObject({ data: { tone: "direct", questions: "more", hopes: ["understand"], hopeNote: "Mornings" } });
  const { id } = await use<Chat>("chats_start", { whatHappened: "A door", happenedOn: "2026-12-28" });
  expect(await prisma.chat.findUnique({ where: { id } })).toMatchObject({ script: "eventLong" });
});

it("the download holds what they have written, and nobody else's", async () => {
  await moment();
  await use("goals_create", { title: "Theirs alone" }, other);
  const text = await use<string>("profile_download");
  expect(text).toContain("Something small");
  expect(text).not.toContain("Theirs alone");
});

describe("a goal", () => {
  it.each([
    ["Keep it going", [{ done: false, followUp: { happened: "It was calmer than usual", lead: "helped", note: "I kept it short" }, ratings: [{ value: 7 }] }]],
    ["It's finished for now", []],
  ])("is talked through once it is ticked off: %s", async (keep, left) => {
    const { id } = await use("goals_create", { title: "Wait until after dinner" });
    await expect(callTool("chats_follow_up", { about: "goal", id }, caller)).rejects.toMatchObject({ code: "not_found" });
    await use("goals_tick", { goalId: id, done: true });
    expect(await home()).toMatchObject({ question: { about: "goal", id } });
    await talk(await use<Chat>("chats_follow_up", { about: "goal", id }), ["It was calmer than usual", "I kept it short", "7", keep]);
    expect(await home()).toMatchObject({ step: null, question: null });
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
