import { prisma } from "@camic/db";
import { CHECKING, HURT, NEARBY, WORN_OUT } from "../chat/scripts/event.ts";
import { MY_STEP } from "../learned.ts";
import type { Caller } from "../tool.ts";
import { callTool } from "../tools/index.ts";
import { PEOPLE, type Person } from "./people.ts";

const DAY = 24 * 60 * 60 * 1000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

/** It deletes and makes accounts, so it only ever runs on a database on this computer. */
function onlyHere() {
  const host = URL.parse(process.env.DATABASE_URL ?? "")?.hostname;
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(host ?? "")) throw new Error("The made-up people are only for a database on your own computer.");
}

type Chat = { id: string; status: string };
/** Answers by question. What isn't here gets the first choice. */
type Answers = Record<string, string>;
type Told = { days: number; title: string; whatHappened: string; teenIds: string[]; answers?: Answers; situations?: string[]; reasons?: string[]; after?: Answers };

/**
 * One parent's history, made by the same tools as in the app, so it always fits the scripts as they are now.
 * Everything is then moved back to the day it is said to have happened.
 */
function historyOf({ id: profileId, market }: Person) {
  // Without AI: every chat runs on its fixed texts, and nothing is sent anywhere.
  const caller: Caller = { profileId, role: "parent", market, channel: "app", aiAgreed: false };

  async function use<T = { id: string }>(name: string, input: object): Promise<T> {
    const result = await callTool(name, input, caller);
    if (result.status !== "ok") throw new Error(`${name} was stopped by the danger check.`);
    return Object.values(result.data)[0] as T;
  }

  async function finish(chat: Chat, answers: Answers, days: number, until?: string) {
    while (chat.status === "open") {
      const turn = await prisma.chatTurn.findFirstOrThrow({ where: { chatId: chat.id }, orderBy: { index: "desc" } });
      if (turn.key === until) break;
      const answer = answers[turn.key] ?? turn.choices[0];
      if (!answer) throw new Error(`The question "${turn.key}" needs an answer in the seed.`);
      chat = await use<Chat>("chats_answer", { chatId: chat.id, index: turn.index, answer });
    }
    const createdAt = ago(days);
    await prisma.chatTurn.updateMany({ where: { chatId: chat.id }, data: { createdAt } });
    await prisma.later.updateMany({ where: { chatId: chat.id }, data: { createdAt } });
    await prisma.chat.update({ where: { id: chat.id }, data: { createdAt, updatedAt: createdAt } });
    return chat;
  }

  const start = ({ days, title, whatHappened, teenIds }: Told) => use<Chat>("chats_start", { title, whatHappened, teenIds, happenedOn: ago(days).toISOString().slice(0, 10) });

  return {
    use,
    finish,
    start,
    teen: async (nickname: string, age: string, identity: string) => (await use("teens_add", { nickname, age, identity })).id,

    /** A moment that was talked through, and how it went when "after" says so. */
    async moment(told: Told) {
      const { days, answers = {}, situations = [], reasons = [], after } = told;
      const chat = await finish(await start(told), { before: "Nothing special, I think. An ordinary day.", ...answers }, days);
      const { id } = await prisma.moment.findFirstOrThrow({ where: { chats: { some: { id: chat.id } } } });
      await prisma.moment.update({ where: { id }, data: { createdAt: ago(days), situations, reasons, sortedAt: ago(days) } });
      if (!after) return;
      const since = days - 3;
      await finish(await use<Chat>("chats_follow_up", { about: "moment", id }), after, since);
      await prisma.followUp.updateMany({ where: { momentId: id }, data: { createdAt: ago(since) } });
    },

    /** A goal, with how close they felt over time: [days ago, 0 to 10]. */
    async goal(answers: Answers, [first, ...later]: [[number, number], ...[number, number][]]) {
      const [days, close] = first;
      await finish(await use<Chat>("chats_open", { kind: "newGoal" }), { ...answers, close: String(close) }, days);
      const goal = await prisma.goal.findFirstOrThrow({ where: { profileId, title: answers.title } });
      await prisma.goal.update({ where: { id: goal.id }, data: { createdAt: ago(days) } });
      await prisma.goalRating.updateMany({ where: { goalId: goal.id }, data: { ratedAt: ago(days) } });
      await prisma.goalRating.createMany({ data: later.map(([at, value]) => ({ goalId: goal.id, value, ratedAt: ago(at) })) });
    },
  };
}

const VERY = { strength: "Very strong" };
const QUITE = { strength: "Quite strong" };
const FADING = { strength: "It's fading" };
const [ROOM, KNOCK, ORDINARY] = NEARBY as [string, string, string];
const calmer = (note: string): Answers => ({ since: "It's been calmer", note });

async function ellen() {
  const { teen, moment, start, finish } = historyOf(PEOPLE.ellen);
  const teenIds = [await teen("Fox", "from13to15", "Girl")];
  await moment({ days: 2, title: "Wouldn't come down for dinner", whatHappened: "I called three times. When I went up she said she wasn't hungry and turned to the wall.", teenIds, answers: { ...QUITE, angle: WORN_OUT, step: KNOCK }, situations: ["meal"] });
  const told = { days: 0.1, title: "Slammed the door", whatHappened: "I asked how the maths test went, and she slammed the door to her room.", teenIds };
  await finish(await start(told), { before: "She had just come in and dropped her bag in the hall.", feeling: "Like I'd done something wrong" }, told.days, "angle");
}

async function johan() {
  const { teen, moment, goal } = historyOf(PEOPLE.johan);
  const teenIds = [await teen("Comet", "from16to17", "Boy")];
  const about = { teenIds, reasons: ["own_say"] };
  await moment({ ...about, days: 33, title: "Came home an hour late", whatHappened: "We had said eleven. He came at midnight and went straight to his room without a word.", answers: { ...VERY, angle: HURT, step: ROOM }, situations: ["plans"], after: calmer("We agreed on it together") });
  await moment({ ...about, days: 26, title: "Cancelled the weekend at the cabin", whatHappened: "He told me on Friday that he wasn't coming. I had already packed.", answers: { ...QUITE, angle: CHECKING, step: ORDINARY }, situations: ["plans"], after: { since: "About the same", note: "We haven't talked about it" } });
  await moment({ ...about, days: 12, title: "One word answers all evening", whatHappened: "I tried to ask about his week and got yes, no and fine.", answers: { ...FADING, angle: WORN_OUT, step: ROOM }, situations: ["evening"], after: calmer("We agreed on it together") });
  await goal({ title: "Ask him before I plan the weekend", step: "I do it once this week" }, [[24, 2], [10, 4]]);
}

async function maria() {
  const { teen, moment, goal, use, finish } = historyOf(PEOPLE.maria);
  const bear = await teen("Bear", "from13to15", "Boy");
  const sparrow = await teen("Sparrow", "from16to17", "Girl");
  const one = { teenIds: [bear] };
  const two = { teenIds: [sparrow], situations: ["evening"] };

  await moment({ ...one, days: 78, title: "Shouted about the dishwasher", whatHappened: "He came home and I asked him to empty the dishwasher. He shouted that I only ever want things from him.", answers: { ...VERY, angle: WORN_OUT, step: ROOM }, situations: ["after_school"] });
  await moment({ ...one, days: 69, title: "The phone at the table", whatHappened: "I asked him to put the phone away at dinner. He left the table and didn't come back.", answers: { ...VERY, angle: HURT, step: KNOCK }, situations: ["screen", "meal"], after: { since: "It's been harder", note: "We keep arguing about it" } });
  await moment({ ...one, days: 60, title: "Homework he hadn't told me about", whatHappened: "His teacher wrote that three hand-ins were missing. He said it was none of my business.", answers: { ...VERY, angle: HURT, step: ROOM }, situations: ["school", "after_school"] });
  await moment({ ...two, days: 52, title: "Awake at two in the morning", whatHappened: "There was light under her door at two. She said she couldn't sleep and that I should stop checking.", answers: { ...QUITE, angle: CHECKING, step: KNOCK } });
  await moment({ ...one, days: 47, title: "Threw his bag in the hall", whatHappened: "He threw his bag at the wall when he came in, and wouldn't say why.", answers: { ...VERY, angle: HURT, step: KNOCK }, situations: ["after_school"], after: calmer("We gave it a few days") });
  await moment({ ...one, days: 36, title: "Turned off the game", whatHappened: "I had said ten more minutes, twice. I pulled the plug and he said that he hates living here.", answers: { ...VERY, angle: WORN_OUT, step: ORDINARY }, situations: ["screen"], after: { since: "About the same", note: "It keeps coming up" } });
  await moment({ ...two, days: 25, title: "Didn't say good night", whatHappened: "She went to bed without a word after I asked about her friends.", answers: { ...QUITE, angle: HURT, step: KNOCK }, reasons: ["friends"], after: calmer(MY_STEP) });
  await finish(await use<Chat>("chats_open", { kind: "lookBack" }), { match: "It's better in some ways, not others", helped: "Waiting before I ask" }, 20);
  await moment({ ...one, days: 17, title: "Straight past me to his room", whatHappened: "I said hi and he walked past me. I let him be, and he came down later by himself.", answers: { ...QUITE, angle: WORN_OUT, step: ROOM }, situations: ["after_school"], after: calmer("We gave it a few days") });
  await moment({ ...one, days: 11, title: "Late to bed because of a video", whatHappened: "He was watching something at eleven. I asked and he said one more minute, and it was one more minute.", answers: { ...FADING, angle: WORN_OUT, step: ORDINARY }, situations: ["screen", "evening"], after: calmer(MY_STEP) });
  await moment({ ...two, days: 9, title: "Crying in the bathroom", whatHappened: "I heard her cry late in the evening. She said it was nothing, and then that it was about a friend.", answers: { ...QUITE, angle: HURT, step: KNOCK }, reasons: ["friends"], after: calmer(MY_STEP) });
  // Old enough to be asked about, and one that is still being tried.
  await moment({ ...one, days: 5, title: "Snapped when I asked about school", whatHappened: "I asked how it was before he had his shoes off. He said that I always start.", answers: { ...FADING, angle: WORN_OUT, step: ORDINARY }, situations: ["after_school", "school"] });
  await moment({ ...one, days: 1, title: "Wouldn't let go of the tablet", whatHappened: "He took it to bed though we had agreed that it stays in the kitchen.", answers: { ...QUITE, angle: CHECKING, step: ROOM }, situations: ["screen"] });

  await goal({ who: "Bear", title: "Wait a while before I ask about their day", step: "I pick a time that is usually calm" }, [[62, 2], [40, 4], [21, 5], [6, 7]]);
  await goal({ who: "Sparrow", title: "Do one thing together every week", step: "I do it once this week" }, [[30, 3], [12, 4]]);
  // Told, but not talked through yet.
  await finish(await use<Chat>("chats_open", { kind: "talk" }), { who: "Sparrow", tell: "She wants to quit handball after eight years" }, 3);
}

async function sam() {
  const { teen, moment, start } = historyOf(PEOPLE.sam);
  const teenIds = [await teen("Moss", "from16to17", "Non-binary")];
  await moment({ days: 6, title: "Skipped practice again", whatHappened: "The coach called. They hadn't been there for two weeks, and I had no idea.", teenIds, answers: { ...VERY, angle: HURT, step: ROOM } });
  const chat = await start({ days: 0, title: "Something they said last night", whatHappened: "They said something that I can't stop thinking about.", teenIds });
  // Stopped by the phrase list, as it would be in the app. What is written here isn't saved.
  const caller: Caller = { profileId: PEOPLE.sam.id, role: "parent", market: PEOPLE.sam.market, channel: "app", aiAgreed: false };
  const result = await callTool("chats_answer", { chatId: chat.id, index: 0, answer: "they said they want to kill themselves" }, caller);
  if (result.status !== "help") throw new Error("The danger check should have stopped this chat.");
}

const HISTORIES = { nina: async () => {}, ellen, johan, maria, sam } satisfies Record<keyof typeof PEOPLE, () => Promise<void>>;

/** Makes the made-up people, or puts them back as they were. Leaves every other account alone. */
export async function seed() {
  onlyHere();
  for (const [key, { id, email, name, market, isNew }] of Object.entries(PEOPLE)) {
    await prisma.user.deleteMany({ where: { OR: [{ id }, { email }] } });
    await prisma.user.create({ data: { id, email, name, emailVerified: true, profile: { create: { role: "parent", market, hopes: isNew ? [] : ["fewer_fights", "understand"] } } } });
    await HISTORIES[key as keyof typeof PEOPLE]();
    // Last, so that nothing here is ever sent to an AI provider.
    if (!isNew) await prisma.profile.update({ where: { id }, data: { aiAgreedAt: ago(80) } });
  }
  await prisma.waitlistEntry.createMany({
    data: Array.from({ length: 12 }, (_, i) => ({ email: `waiting-${i + 1}@dev.example.com`, createdAt: ago(40 - i * 3), invitedAt: i < 4 ? ago(5) : null })),
    skipDuplicates: true,
  });
}
