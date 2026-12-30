import { prisma } from "@camic/db";
import { z } from "zod";
import { findPatterns } from "../patterns.ts";
import { headerFor } from "../pictures/header.ts";
import { PictureOut } from "../pictures/index.ts";
import { defineTool } from "../tool.ts";
import { GoalOut, goalToOut, goalWithAll } from "./goals.ts";
import { MomentOut, momentToOut, momentWithAll } from "./moments.ts";
import { LearnedOut, PatternOut, learnedBy } from "./patterns.ts";
import { TeenIds, idsOf } from "./teens.ts";

const Question = z.object({
  about: z.enum(["chat", "moment", "goal", "look_back"]).describe("chat goes on with chats_get, a moment or goal opens with chats_follow_up, and look_back with chats_open"),
  id: z.string(),
  label: z.string(),
  title: z.string(),
  text: z.string().nullable(),
  action: z.string(),
  notYet: z.string().nullable().describe("A second answer, which puts a moment off with moments_ask_later"),
  teenIds: TeenIds,
});
type Question = z.input<typeof Question>;

const DAY = 24 * 60 * 60 * 1000;
/** Long enough to have tried the step, and short enough to remember it. After a month we stop asking. */
const ASK_AFTER = 3 * DAY;
const STOP_ASKING_AFTER = 30 * DAY;
const LOOK_BACK_EVERY = 28 * DAY;
/** Before this many moments there is nothing to look back at, and no pattern to find. */
const ENOUGH = 3;

export const homeGet = defineTool({
  name: "home_get",
  description: "What to show the parent right now, in sections: one question for them, the step they are trying, goals, moments, patterns, and what has helped.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({ localTime: z.iso.datetime({ offset: true }).optional().describe("The time where the parent is, such as 2026-12-30T15:10:00+01:00") }),
  output: z.object({
    paused: z.boolean().describe("A crisis is open, so no chat goes on until the parent has seen the help"),
    header: z
      .object({ title: z.string(), text: z.string(), picture: PictureOut, isDark: z.boolean().describe("The text on the picture has to be light") })
      .nullable()
      .describe("What they have in focus right now, on a picture of a place"),
    question: Question.nullable().describe("The one thing to answer now"),
    step: z.object({ momentId: z.string(), title: z.string(), text: z.string(), teenIds: TeenIds }).nullable().describe("What they are trying this week"),
    goals: z.array(GoalOut),
    moments: z.array(MomentOut).describe("The latest. Empty once there are patterns to show instead"),
    laters: z.array(z.object({ id: z.string(), title: z.string(), chatId: z.string().nullable().describe("The chat that offers to go on with it. Null: open a new one with chats_open"), teenIds: TeenIds })).describe("Mentioned, without a chat of its own yet"),
    lookingFor: z.object({ count: z.int(), needed: z.int(), teenIds: TeenIds }).nullable().describe("How far it is to a first pattern"),
    patterns: z.array(PatternOut),
    learned: z.array(LearnedOut),
    remindAt: z.iso.datetime().nullable().describe("When there will be something new to ask. The app plans its reminder from this, if they want one"),
  }),
  async run({ localTime }, { profileId }) {
    const nothing = { paused: false, header: null, question: null, step: null, goals: [], moments: [], laters: [], lookingFor: null, patterns: [], learned: [], remindAt: null };
    if (await prisma.crisis.count({ where: { profileId, closedAt: null } })) return { ...nothing, paused: true };

    const now = Date.now();
    const teens = { select: { id: true, nickname: true } };
    // One still open is shown as itself, and nobody is asked again about something that ended with help.
    const noChatLeft = { chats: { none: { status: { not: "done" } } } } as const;
    const [open, goals, doneGoal, waiting, moments, laters, patterns, learned, first, lastLookBack] = await Promise.all([
      prisma.chat.findFirst({ where: { profileId, status: "open", OR: [{ whatHappened: { not: null } }, { turns: { some: { answer: { not: null } } } }] }, orderBy: { updatedAt: "desc" }, include: { teens } }),
      prisma.goal.findMany({ where: { profileId, closedAt: null }, orderBy: { createdAt: "asc" }, take: 3, include: goalWithAll }),
      prisma.goal.findFirst({ where: { profileId, doneAt: { not: null }, closedAt: null, ...noChatLeft }, orderBy: { doneAt: "desc" }, include: { teens } }),
      prisma.moment.findMany({ where: { profileId, step: { not: null }, createdAt: { gt: new Date(now - STOP_ASKING_AFTER) }, followUps: { none: {} }, ...noChatLeft }, orderBy: { createdAt: "desc" }, include: { teens } }),
      prisma.moment.findMany({ where: { profileId }, orderBy: [{ happenedOn: "desc" }, { id: "desc" }], take: 5, include: momentWithAll }),
      prisma.later.findMany({ where: { profileId }, orderBy: { createdAt: "desc" }, take: 3, include: { teens } }),
      findPatterns(profileId),
      learnedBy(profileId),
      prisma.moment.findFirst({ where: { profileId }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
      prisma.chat.findFirst({ where: { profileId, script: "lookBack", turns: { some: { answer: { not: null } } } }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    ]);

    const asksAt = (m: (typeof waiting)[number]) => m.askAt?.getTime() ?? m.createdAt.getTime() + ASK_AFTER;
    const isDue = (m: (typeof waiting)[number]) => now >= asksAt(m);
    const due = waiting.find(isDue);
    const trying = waiting.find((m) => !isDue(m));
    const lookedBack = (lastLookBack ?? first)?.createdAt.getTime() ?? now;

    const questions: Question[] = [];
    if (open) questions.push({ about: "chat", id: open.id, label: "Go on where you were", title: open.title, text: null, action: "Go on", notYet: null, teenIds: idsOf(open.teens) });
    if (doneGoal) questions.push({ about: "goal", id: doneGoal.id, label: "How did it go?", title: doneGoal.title, text: "It takes about two minutes.", action: "Tell me how it went", notYet: null, teenIds: idsOf(doneGoal.teens) });
    if (due) questions.push({ about: "moment", id: due.id, label: due.title, title: "How did your small step go?", text: due.step, action: "Tell me what you noticed", notYet: "I didn't get to it", teenIds: idsOf(due.teens) });
    if (moments.length >= ENOUGH && now - lookedBack > LOOK_BACK_EVERY)
      questions.push({ about: "look_back", id: "look_back", label: "Four weeks have gone by", title: "Shall we look back together?", text: "See what has changed, and choose which goals to keep.", action: "Look back with me", notYet: null, teenIds: [] });

    // A reminder comes at the time of day they chose, up to a day later, and the question has to be there still.
    const steps = waiting.filter((m) => asksAt(m) + DAY < m.createdAt.getTime() + STOP_ASKING_AFTER).map(asksAt);
    const coming = [...steps, ...(moments.length >= ENOUGH ? [lookedBack + LOOK_BACK_EVERY] : [])].filter((at) => at > now);

    // Counted for one teen at a time, like the patterns: the one with the most so far.
    const counts = new Map<string, number>();
    for (const m of moments) for (const id of m.teens.length ? idsOf(m.teens) : [""]) counts.set(id, (counts.get(id) ?? 0) + 1);
    const [closest] = [...counts].sort((a, b) => b[1] - a[1]);

    const question = questions[0] ?? null;
    return {
      ...nothing,
      header: headerFor({ localTime, due: question?.about === "moment" ? due : undefined, trying, patterns, learned, hasQuestion: question !== null, isNew: !moments.length }),
      question,
      step: trying?.step ? { momentId: trying.id, title: trying.step, text: "I'll ask how it went in a few days.", teenIds: idsOf(trying.teens) } : null,
      goals: goals.map(goalToOut),
      moments: patterns.length ? [] : moments.map(momentToOut),
      laters: laters.map((l) => ({ id: l.id, title: l.title, chatId: l.whatHappened === null ? null : l.chatId, teenIds: idsOf(l.teens) })),
      lookingFor: closest && !patterns.length && closest[1] < ENOUGH ? { count: closest[1], needed: ENOUGH, teenIds: closest[0] ? [closest[0]] : [] } : null,
      // The ones they haven't answered first.
      patterns: patterns.toSorted((a, b) => Number(a.answer !== null) - Number(b.answer !== null)).slice(0, 5),
      learned,
      remindAt: coming.length ? new Date(Math.min(...coming)).toISOString() : null,
    };
  },
});
