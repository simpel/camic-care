import { type ChatTurn, prisma } from "@camic/db";
import { z } from "zod";
import { NoAnswer } from "../ai/ask.ts";
import { type History, findDanger } from "../chat/check.ts";
import type { About, Answers, Question } from "../chat/script.ts";
import { SCRIPTS, type ScriptName, keyAfter, questionIn, scriptOf } from "../chat/scripts/index.ts";
import { SOURCES, Source } from "../chat/sources.ts";
import { type Mask, maskFor } from "../chat/teens.ts";
import { write } from "../chat/write.ts";
import type { DangerKind } from "../safety/detect.ts";
import { type Access, type Caller, DangerFound, ToolError, defineTool } from "../tool.ts";
import { TeenIds, idsOf, ownTeens } from "./teens.ts";

const access: Access = { channels: ["app"], roles: ["parent"], markets: "all" };

const SoFar = z.array(z.object({ label: z.string(), text: z.string() }));

const Turn = z.object({
  index: z.int(),
  step: z.int().describe("Index in steps"),
  lines: z.array(z.string()),
  choices: z.array(z.string()).describe("Answers to tap. The parent can always write their own instead"),
  byAi: z.boolean(),
  why: Source.nullable().describe('What "Why I\'m asking this" shows'),
  soFar: SoFar.describe("What the chat has led to, to show after the first line. Usually empty"),
  answer: z.string().nullable(),
});

const Chat = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(["open", "done", "stopped"]),
  steps: z.array(z.string()),
  turns: z.array(Turn).describe("Oldest first. While the chat is open, the last one waits for an answer"),
  teenIds: TeenIds,
});

const Reply = z.object({
  chat: Chat,
  showHelp: z.boolean().describe("The AI check for danger couldn't run, so help has to be easy to see"),
});

type FullChat = About & { turns: ChatTurn[] };

const answersIn = (turns: ChatTurn[]): Answers => Object.fromEntries(turns.flatMap((t) => (t.answer === null ? [] : [[t.key, t.answer]])));

function toOut(chat: FullChat): z.input<typeof Chat> {
  const script = scriptOf(chat);
  const soFar = script.soFar(answersIn(chat.turns)).flatMap(({ label, text }) => (text ? [{ label, text }] : []));
  return {
    id: chat.id,
    title: chat.title,
    status: chat.status,
    steps: [...script.steps],
    turns: chat.turns.map((turn) => {
      const { step, source, showsSoFar } = questionIn(script, turn.key);
      const { index, lines, choices, byAi, answer } = turn;
      return { index, step, lines, choices, byAi, why: source && SOURCES[source], soFar: showsSoFar ? soFar : [], answer };
    }),
    teenIds: idsOf(chat.teens),
  };
}

const withAll = { turns: { orderBy: { index: "asc" } }, moment: true, goal: true, teens: true } as const;

async function find(id: string, profileId: string): Promise<FullChat> {
  const chat = await prisma.chat.findFirst({ where: { id, profileId }, include: withAll });
  if (!chat) throw new ToolError("not_found", "There is no chat with that id.");
  return chat;
}

/** A crisis belongs to the account: no chat goes on, old or new, until the parent has closed it. */
async function stopWhileInCrisis(profileId: string) {
  const open = await prisma.crisis.findMany({ where: { profileId, closedAt: null }, orderBy: { openedAt: "asc" } });
  if (open.length) throw new DangerFound(open.map((c) => c.kind as DangerKind));
}

/** True when the AI has looked. False when it couldn't or mayn't, and then no AI writes the next reply either. */
async function lookForDanger(aiAgreed: boolean, happened: string, history: History, latest: string): Promise<boolean> {
  if (!aiAgreed) return false;
  try {
    const found = await findDanger(happened, history, latest);
    if (found.length) throw new DangerFound(found);
    return true;
  } catch (error) {
    if (error instanceof NoAnswer) return false;
    throw error;
  }
}

const sourceVersion = ({ source }: Question) => source && SOURCES[source].version;

/** What the AI mustn't see is every nickname, also of the teens that this chat isn't about. */
const maskOf = async (profileId: string): Promise<Mask> => maskFor(await prisma.teen.findMany({ where: { profileId }, orderBy: { createdAt: "asc" } }));

const DAY = 24 * 60 * 60 * 1000;
const CHATS_A_DAY = 20;

const firstWords = (text: string) => {
  const words = text.split(/\s+/);
  return words.slice(0, 6).join(" ").slice(0, 60) + (words.length > 6 ? "…" : "");
};

async function stopWhenTooMany(profileId: string) {
  const today = await prisma.chat.count({ where: { profileId, createdAt: { gt: new Date(Date.now() - DAY) } } });
  if (today >= CHATS_A_DAY) throw new ToolError("limit_reached", "That's a lot of chats for one day. You can start a new one tomorrow.");
}

/** What every new chat has: its script, and the first question. */
async function opening(script: ScriptName, { profileId }: Caller, happened: string, mask: Mask, useAi: boolean) {
  const [key, question] = Object.entries(SCRIPTS[script].questions)[0]!;
  const { lines, choices, byAi } = await write(question, {}, happened, [], mask, useAi);
  return { profileId, script, scriptVersion: SCRIPTS[script].version, turns: { create: { index: 0, key, lines, choices, byAi, sourceVersion: sourceVersion(question) } } };
}

export const chatsStart = defineTool({
  name: "chats_start",
  description: "Starts a guided chat about one moment with a teen. The app decides the questions and their order.",
  access,
  readOnly: false,
  isChat: true,
  input: z.object({
    whatHappened: z.string().trim().min(1).max(2000),
    title: z.string().trim().min(1).max(60).optional(),
    happenedOn: z.iso.date().describe("The day it happened, as YYYY-MM-DD"),
    teenIds: TeenIds.default([]),
  }),
  output: Reply,
  async run({ whatHappened, title, happenedOn, teenIds }, caller) {
    const { profileId, aiAgreed } = caller;
    await stopWhileInCrisis(profileId);
    await stopWhenTooMany(profileId);
    const teens = await ownTeens(teenIds, profileId);

    const mask = await maskOf(profileId);
    const happened = mask.hide(whatHappened);
    const checked = await lookForDanger(aiAgreed, happened, [], happened);
    const chat = await prisma.chat.create({
      data: { ...(await opening("event", caller, happened, mask, checked)), title: title ?? firstWords(whatHappened), whatHappened, happenedOn: new Date(happenedOn), teens },
      include: withAll,
    });
    return { chat: toOut(chat), showHelp: !checked };
  },
});

export const chatsFollowUp = defineTool({
  name: "chats_follow_up",
  description: "Opens the short chat about how it went after a moment, or with a goal the parent has ticked off. Goes on with one that is already open.",
  access,
  readOnly: false,
  isChat: true,
  input: z.object({ about: z.enum(["moment", "goal"]), id: z.string() }),
  output: Reply,
  async run({ about, id }, caller) {
    const { profileId } = caller;
    await stopWhileInCrisis(profileId);
    const link = about === "moment" ? { momentId: id } : { goalId: id };
    const script = about === "moment" ? "momentFollowUp" : "goalFollowUp";
    const open = await prisma.chat.findFirst({ where: { profileId, ...link, script, status: "open" }, include: withAll });
    if (open) return { chat: toOut(open), showHelp: false };

    const include = { teens: { select: { id: true } } };
    const subject =
      about === "moment"
        ? await prisma.moment.findFirst({ where: { id, profileId }, include })
        : await prisma.goal.findFirst({ where: { id, profileId, closedAt: null, doneAt: { not: null } }, include });
    if (!subject) throw new ToolError("not_found", about === "moment" ? "There is no moment with that id." : "There is no goal with that id that has been ticked off.");
    await stopWhenTooMany(profileId);
    // The first question is always a fixed one, so nothing is sent anywhere.
    const start = await opening(script, caller, "", maskFor([]), false);
    const chat = await prisma.chat.create({ data: { ...start, ...link, title: subject.title, teens: { connect: subject.teens } }, include: withAll });
    return { chat: toOut(chat), showHelp: false };
  },
});

export const chatsAnswer = defineTool({
  name: "chats_answer",
  description: "Answers the last question in a guided chat and gives back the chat with the next one.",
  access,
  readOnly: false,
  isChat: true,
  input: z.object({
    chatId: z.string(),
    index: z.int().min(0).describe("Which turn this answers, so that sending it twice does no harm"),
    answer: z.string().trim().min(1).max(2000),
  }),
  output: Reply,
  async run({ chatId, index, answer }, { profileId, aiAgreed }) {
    await stopWhileInCrisis(profileId);
    const chat = await find(chatId, profileId);
    const turn = chat.turns.at(-1);
    // Already answered, by an earlier try or another phone: show where the chat is.
    if (!turn || chat.status !== "open" || turn.index !== index) return { chat: toOut(chat), showHelp: false };

    const script = scriptOf(chat);
    const mask = await maskOf(profileId);
    const happened = mask.hide(script.background(chat));
    const history = chat.turns.slice(0, -1).map((t) => ({ asked: mask.hide(t.lines.join(" ")), answered: mask.hide(t.answer ?? "") }));
    const latest = { asked: mask.hide(turn.lines.join(" ")), answered: mask.hide(answer) };
    // Our own choices have been checked already.
    const checked = (aiAgreed && turn.choices.includes(answer)) || (await lookForDanger(aiAgreed, happened, history, latest.answered));

    const answers: Answers = { ...answersIn(chat.turns), [turn.key]: answer };
    const next = keyAfter(script, turn.key);
    if (!next) throw new Error("An open chat had no next question.");
    const question = questionIn(script, next);
    const { lines, choices, byAi } = await write(question, answers, happened, [...history, latest], mask, checked);

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.chatTurn.updateMany({ where: { id: turn.id, answer: null, chat: { status: "open" } }, data: { answer } });
      if (count === 0) return;
      await tx.chatTurn.create({ data: { chatId, index: index + 1, key: next, lines, choices, byAi, sourceVersion: sourceVersion(question) } });
      await questionIn(script, turn.key).save?.(tx, chat, answers);
      await tx.chat.update({ where: { id: chatId }, data: { status: keyAfter(script, next) ? "open" : "done" } });
    });
    return { chat: toOut(await find(chatId, profileId)), showHelp: !checked };
  },
});

export const chatsGet = defineTool({
  name: "chats_get",
  description: "Gives back one guided chat, to read or to go on with.",
  access,
  readOnly: true,
  input: z.object({ chatId: z.string() }),
  output: z.object({ chat: Chat }),
  run: async ({ chatId }, { profileId }) => ({ chat: toOut(await find(chatId, profileId)) }),
});
