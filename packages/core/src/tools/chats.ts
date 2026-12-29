import { type ChatTurn, type EventChat, prisma } from "@camic/db";
import { z } from "zod";
import { NoAnswer } from "../ai/ask.ts";
import { type History, findDanger } from "../chat/check.ts";
import { type Answers, FLOW, FLOW_VERSION, KEYS, type Key, STEPS, keyAfter, reading } from "../chat/flow.ts";
import { SOURCES, Source } from "../chat/sources.ts";
import { write } from "../chat/write.ts";
import type { DangerKind } from "../safety/detect.ts";
import { type Access, DangerFound, ToolError, defineTool } from "../tool.ts";

const access: Access = { channels: ["app"], roles: ["parent"], markets: "all" };

const Turn = z.object({
  index: z.int(),
  step: z.int().describe("Index in steps"),
  lines: z.array(z.string()),
  choices: z.array(z.string()).describe("Answers to tap. The parent can always write their own instead"),
  byAi: z.boolean(),
  why: Source.nullable().describe('What "Why I\'m asking this" shows'),
  answer: z.string().nullable(),
});

const Chat = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(["open", "done", "stopped"]),
  steps: z.array(z.string()),
  turns: z.array(Turn).describe("Oldest first. While the chat is open, the last one waits for an answer"),
  soFar: z.object({ firstFeeling: z.string().nullable(), otherAngle: z.string().nullable(), need: z.string().nullable(), step: z.string().nullable() }),
});

const Reply = z.object({
  chat: Chat,
  showHelp: z.boolean().describe("The AI check for danger couldn't run, so help has to be easy to see"),
});

type FullChat = EventChat & { turns: ChatTurn[] };

const isKey = (key: string): key is Key => (KEYS as readonly string[]).includes(key);
const questionOf = (turn: ChatTurn) => {
  if (!isKey(turn.key)) throw new Error("A saved chat has a question the app no longer knows.");
  return FLOW[turn.key];
};
const answersIn = (turns: ChatTurn[]): Answers => Object.fromEntries(turns.flatMap((t) => (t.answer === null ? [] : [[t.key, t.answer]])));

function toOut(chat: FullChat): z.input<typeof Chat> {
  const answers = answersIn(chat.turns);
  return {
    id: chat.id,
    title: chat.title,
    status: chat.status,
    steps: [...STEPS],
    turns: chat.turns.map((turn) => {
      const { step, source } = questionOf(turn);
      return { index: turn.index, step, lines: turn.lines, choices: turn.choices, byAi: turn.byAi, why: source && SOURCES[source], answer: turn.answer };
    }),
    soFar: { firstFeeling: answers.feeling ?? null, otherAngle: reading(answers) ?? null, need: answers.need ?? null, step: answers.step ?? null },
  };
}

const withTurns = { turns: { orderBy: { index: "asc" } } } as const;

async function find(id: string, profileId: string): Promise<FullChat> {
  const chat = await prisma.eventChat.findFirst({ where: { id, profileId }, include: withTurns });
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

const sourceVersion = (key: Key) => {
  const { source } = FLOW[key];
  return source && SOURCES[source].version;
};

const DAY = 24 * 60 * 60 * 1000;
const CHATS_A_DAY = 20;

const firstWords = (text: string) => {
  const words = text.split(/\s+/);
  return words.slice(0, 6).join(" ").slice(0, 60) + (words.length > 6 ? "…" : "");
};

export const chatsStart = defineTool({
  name: "chats_start",
  description: "Starts a guided chat about one moment with the teen. The app decides the questions and their order.",
  access,
  readOnly: false,
  isChat: true,
  input: z.object({
    whatHappened: z.string().trim().min(1).max(2000),
    title: z.string().trim().min(1).max(60).optional(),
    happenedOn: z.iso.date().describe("The day it happened, as YYYY-MM-DD"),
  }),
  output: Reply,
  async run({ whatHappened, title, happenedOn }, { profileId, aiAgreed }) {
    await stopWhileInCrisis(profileId);
    const today = await prisma.eventChat.count({ where: { profileId, createdAt: { gt: new Date(Date.now() - DAY) } } });
    if (today >= CHATS_A_DAY) throw new ToolError("limit_reached", "That's a lot of chats for one day. You can start a new one tomorrow.");

    const checked = await lookForDanger(aiAgreed, whatHappened, [], whatHappened);
    const key = KEYS[0];
    const { lines, choices, byAi } = await write(key, {}, whatHappened, [], checked);
    const chat = await prisma.eventChat.create({
      data: {
        profileId,
        flowVersion: FLOW_VERSION,
        title: title ?? firstWords(whatHappened),
        whatHappened,
        happenedOn: new Date(happenedOn),
        turns: { create: { index: 0, key, lines, choices, byAi, sourceVersion: sourceVersion(key) } },
      },
      include: withTurns,
    });
    return { chat: toOut(chat), showHelp: !checked };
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
    if (!turn || chat.status !== "open" || turn.index !== index || !isKey(turn.key)) return { chat: toOut(chat), showHelp: false };

    const history = chat.turns.slice(0, -1).map((t) => ({ asked: t.lines.join(" "), answered: t.answer ?? "" }));
    // Our own choices have been checked already.
    const checked = (aiAgreed && turn.choices.includes(answer)) || (await lookForDanger(aiAgreed, chat.whatHappened, history, answer));

    const answers: Answers = { ...answersIn(chat.turns), [turn.key]: answer };
    const next = keyAfter(turn.key);
    if (!next) throw new Error("An open chat had no next question.");
    const said = await write(next, answers, chat.whatHappened, [...history, { asked: turn.lines.join(" "), answered: answer }], checked);

    await prisma.$transaction(async (tx) => {
      const { count } = await tx.chatTurn.updateMany({ where: { id: turn.id, answer: null, chat: { status: "open" } }, data: { answer } });
      if (count === 0) return;
      const { lines, choices, byAi } = said;
      await tx.chatTurn.create({ data: { chatId, index: index + 1, key: next, lines, choices, byAi, sourceVersion: sourceVersion(next) } });
      // The step is the point of the chat, so the moment is saved then, even if they leave before the last questions.
      if (turn.key === "step") {
        const { title, whatHappened, happenedOn } = chat;
        await tx.moment.create({ data: { profileId, title, whatHappened, happenedOn, firstFeeling: answers.feeling, otherAngle: reading(answers), step: answer } });
      }
      await tx.eventChat.update({ where: { id: chatId }, data: { status: keyAfter(next) ? "open" : "done" } });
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

export const chatsList = defineTool({
  name: "chats_list",
  description: "Lists the parent's guided chats, the latest first.",
  access,
  readOnly: true,
  input: z.object({}),
  output: z.object({ chats: z.array(z.object({ id: z.string(), title: z.string(), status: Chat.shape.status, updatedAt: z.iso.datetime() })) }),
  async run(_input, { profileId }) {
    const chats = await prisma.eventChat.findMany({ where: { profileId }, orderBy: { updatedAt: "desc" }, take: 100 });
    return { chats: chats.map((c) => ({ ...c, updatedAt: c.updatedAt.toISOString() })) };
  },
});
