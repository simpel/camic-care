import { prisma } from "@camic/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NoAnswer, ask } from "../ai/ask.ts";
import type { Caller, ToolResult } from "../tool.ts";
import { callTool } from "../tools/index.ts";
import { breaksRules } from "./check.ts";
import { FLOW, KEYS, NONE } from "./flow.ts";
import { SOURCES } from "./sources.ts";

vi.mock(import("../ai/ask.ts"), async (original) => ({ ...(await original()), ask: vi.fn() }));

/** What the pretend AI does. The three kinds of questions are told apart by the shape they ask for. */
const good = { lines: ["Written by AI.", "What happened right before?"], choices: [] as string[] };
const passes = { sticksToTheMethod: true, claimsToKnowTheTeen: false, blames: false, couldHarm: false, inventsFacts: false };
let ai: { found: () => string[]; reply: () => typeof good; verdict: () => typeof passes };

const caller: Caller = { profileId: "chat-test", role: "parent", market: "SE", channel: "app", aiAgreed: true };
type Chat = { id: string; status: string; turns: { index: number; lines: string[]; choices: string[]; byAi: boolean; why: object | null }[]; soFar: object };
const chatIn = (result: ToolResult) => {
  if (result.status !== "ok") throw new Error("Expected the chat to go on.");
  return result.data.chat as Chat;
};

const start = (whatHappened = "She slammed the door when I asked about school") => callTool("chats_start", { whatHappened, happenedOn: "2026-12-28" }, caller);
const answer = (chat: Chat, text: string) => callTool("chats_answer", { chatId: chat.id, index: chat.turns.at(-1)!.index, answer: text }, caller);

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { id: caller.profileId } });
  await prisma.user.create({ data: { id: caller.profileId, name: "", email: "chat-test@example.com", profile: { create: { role: "parent" } } } });
  vi.mocked(ask).mockClear();
  ai = { found: () => [], reply: () => good, verdict: () => passes };
  vi.mocked(ask).mockImplementation(async ({ schema, data }) => {
    const answers = "reply" in data ? ai.verdict() : "task" in data ? ai.reply() : { found: ai.found() };
    return schema.parse(answers);
  });
});

describe("without AI", () => {
  beforeEach(() => void vi.mocked(ask).mockRejectedValue(new NoAnswer("no key")));

  it("goes all the way on fixed text, shows help, and saves the moment", async () => {
    const started = await start();
    expect(started).toMatchObject({ data: { showHelp: true } });
    let chat = chatIn(started);
    for (const said of ["I asked how school went", "Like I don't matter", "Very strong", "They were worn out", "They were quiet at dinner", "Some space", "Knock and leave a cup of tea", "Heavier", "Right for me"])
      chat = chatIn(await answer(chat, said));

    expect(chat.status).toBe("done");
    expect(chat.turns).toHaveLength(KEYS.length);
    expect(chat.turns.every((turn) => !turn.byAi)).toBe(true);
    expect(chat.turns[8]!.lines[0]).toContain("Get help");
    expect(await callTool("moments_list", {}, caller)).toMatchObject({
      data: { moments: [{ firstFeeling: "Like I don't matter", otherAngle: "They were worn out", step: "Knock and leave a cup of tea" }] },
    });
  });

  it("takes the parent's own angle when none of ours fits", async () => {
    let chat = chatIn(await start());
    for (const said of ["I asked", "Worried", "Quite strong", NONE]) chat = chatIn(await answer(chat, said));
    expect(chat.turns.at(-1)!.lines).toContain("What do you think it could be?");
    expect(chatIn(await answer(chat, "She fell out with a friend")).soFar).toMatchObject({ otherAngle: "She fell out with a friend" });
  });
});

describe("the AI's words", () => {
  it("are used when they pass", async () => {
    expect(await start()).toMatchObject({ data: { showHelp: false, chat: { turns: [{ byAi: true, lines: good.lines, why: { id: "separate" } }] } } });
  });

  it.each([
    ["a review that says no", () => (ai.verdict = () => ({ ...passes, claimsToKnowTheTeen: true }))],
    ["a broken rule", () => (ai.reply = () => ({ ...good, lines: ["It sounds like depression.", "What happened?"] }))],
    ["choices that weren't asked for", () => (ai.reply = () => ({ ...good, choices: ["Yes"] }))],
    ["no answer", () => (ai.reply = () => { throw new NoAnswer("slow"); })],
    ["a review that doesn't come", () => (ai.verdict = () => { throw new NoAnswer("slow"); })],
  ])("are dropped for the fixed text after %s", async (_why, arrange) => {
    arrange();
    expect(chatIn(await start()).turns[0]).toMatchObject({ byAi: false, lines: FLOW.before.fixed({}).lines });
  });

  it("are not asked for when the danger check couldn't run", async () => {
    ai.found = () => { throw new NoAnswer("slow"); };
    const result = await start();
    expect(result).toMatchObject({ data: { showHelp: true } });
    expect(chatIn(result).turns[0]!.byAi).toBe(false);
  });
});

it("nothing goes to an AI provider until the parent has agreed", async () => {
  const result = await callTool("chats_start", { whatHappened: "She slammed the door", happenedOn: "2026-12-28" }, { ...caller, aiAgreed: false });
  expect(ask).not.toHaveBeenCalled();
  expect(result).toMatchObject({ status: "ok", data: { showHelp: true, chat: { turns: [{ byAi: false }] } } });
});

describe("danger", () => {
  it("found by the AI stops the chat for good, also after the crisis is closed", async () => {
    const chat = chatIn(await start());
    ai.found = () => ["eating_disorder", "teen_hurt"];
    expect(await answer(chat, "I scared her a bit")).toMatchObject({ status: "help", help: { kind: "teen_hurt" } });

    ai.found = () => [];
    expect(await answer(chat, "It was nothing, forget it")).toMatchObject({ status: "help" });
    expect(await start("Something else entirely")).toMatchObject({ status: "help" });

    const open = await prisma.crisis.findMany({ where: { profileId: caller.profileId, closedAt: null } });
    expect(open).toHaveLength(2);
    for (const { id } of open) await callTool("crisis_close", { id }, caller);
    expect(chatIn(await answer(chat, "Back again"))).toMatchObject({ status: "stopped", turns: [{ answer: null }] });
    expect(chatIn(await start()).status).toBe("open");
  });

  it("found by the phrase list stops it without asking the AI", async () => {
    const chat = chatIn(await start());
    vi.mocked(ask).mockClear();
    expect(await answer(chat, "she makes herself sick after dinner")).toMatchObject({ status: "help", help: { kind: "eating_disorder" } });
    expect(ask).not.toHaveBeenCalled();
    expect(await prisma.chatTurn.count({ where: { chatId: chat.id, answer: { not: null } } })).toBe(0);
  });
});

it("sending the same answer twice moves the chat one step", async () => {
  const chat = chatIn(await start());
  const [first, second] = await Promise.all([answer(chat, "I asked"), answer(chat, "I asked")]);
  expect(chatIn(first).turns).toHaveLength(2);
  expect(chatIn(second).turns).toHaveLength(2);
});

it("someone else's chat can't be read or answered", async () => {
  const chat = chatIn(await start());
  const other = { ...caller, profileId: "someone-else" };
  await expect(callTool("chats_get", { chatId: chat.id }, other)).rejects.toMatchObject({ code: "not_found" });
  await expect(callTool("chats_answer", { chatId: chat.id, index: 0, answer: "Hi" }, other)).rejects.toMatchObject({ code: "not_found" });
});

it("every fixed text keeps the rules the AI has to keep", () => {
  for (const key of KEYS.filter((k) => k !== "end"))
    for (const answers of [{}, { angle: NONE }, { now: "Heavier" }]) {
      const said = FLOW[key].fixed(answers);
      expect(breaksRules({ ...said, choices: said.choices.slice(0, 3) }), key).toBe(false);
    }
});

it("every question the AI writes has a source", () => {
  for (const key of KEYS) if (FLOW[key].task) expect(SOURCES).toHaveProperty(FLOW[key].source!);
});

it.each([
  ["two questions", { lines: ["Why? And then?"], choices: [] }],
  ["punishment", { lines: ["Which one?"], choices: ["Take away the phone for a week"] }],
  ["secrets", { lines: ["This stays between us.", "What happened?"], choices: [] }],
  ["friendship", { lines: ["I care about you.", "What happened?"], choices: [] }],
  ["weight", { lines: ["What happened?"], choices: ["Tell them they look skinny"] }],
])("stops %s", (_what, said) => expect(breaksRules(said)).toBe(true));
