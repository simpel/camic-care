import { prisma } from "@camic/db";
import { z } from "zod";
import { findPatterns } from "../patterns.ts";
import { defineTool } from "../tool.ts";
import { TeenIds, idsOf } from "./teens.ts";

const Card = z.object({
  about: z.enum(["chat", "moment", "goal", "pattern"]).describe("What id belongs to. A moment or goal opens with chats_follow_up, and a pattern is its key"),
  id: z.string(),
  label: z.string(),
  title: z.string(),
  text: z.string().nullable(),
  action: z.string().nullable().describe("What to tap. Null when there is nothing to do yet"),
  teenIds: TeenIds,
});
type Card = z.input<typeof Card>;

const DAY = 24 * 60 * 60 * 1000;
/** Long enough to have tried the step, and short enough to remember it. After a month we stop asking. */
const ASK_AFTER = 3 * DAY;
const STOP_ASKING_AFTER = 30 * DAY;
/** Home is a place to start, not a list of things left undone. */
const MOST_QUESTIONS = 2;

export const homeGet = defineTool({
  name: "home_get",
  description: "What to show the parent first right now, the most important first: chats to go on with, follow-ups that are due, the step they are trying and a pattern they haven't seen.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: z.object({ paused: z.boolean().describe("A crisis is open, so no chat goes on until the parent has seen the help"), cards: z.array(Card) }),
  async run(_input, { profileId }) {
    if (await prisma.crisis.count({ where: { profileId, closedAt: null } })) return { paused: true, cards: [] };

    const now = Date.now();
    const teens = { select: { id: true } };
    // One still open is shown as itself, and nobody is asked again about something that ended with help.
    const noChatLeft = { chats: { none: { status: { not: "done" } } } } as const;
    const [open, goals, moments, patterns] = await Promise.all([
      prisma.chat.findMany({ where: { profileId, status: "open" }, orderBy: { updatedAt: "desc" }, take: 3, include: { teens } }),
      prisma.goal.findMany({ where: { profileId, doneAt: { not: null }, closedAt: null, ...noChatLeft }, orderBy: { doneAt: "desc" }, take: MOST_QUESTIONS, include: { teens } }),
      prisma.moment.findMany({
        where: { profileId, step: { not: null }, createdAt: { gt: new Date(now - STOP_ASKING_AFTER) }, followUps: { none: {} }, ...noChatLeft },
        orderBy: { createdAt: "desc" },
        include: { teens },
      }),
      findPatterns(profileId),
    ]);

    const isDue = (moment: { createdAt: Date }) => moment.createdAt.getTime() < now - ASK_AFTER;
    const trying = moments.find((m) => !isDue(m));
    const questions: Card[] = [
      ...goals.map((g): Card => ({ about: "goal", id: g.id, label: "How did it go?", title: g.title, text: null, action: "Tell me how it went", teenIds: idsOf(g.teens) })),
      ...moments.filter(isDue).map((m): Card => ({ about: "moment", id: m.id, label: "How did this go?", title: m.title, text: m.step, action: "Tell me how it went", teenIds: idsOf(m.teens) })),
    ];
    const cards: Card[] = [
      ...open.map((c): Card => ({ about: "chat", id: c.id, label: "Go on where you were", title: c.title, text: null, action: "Go on", teenIds: idsOf(c.teens) })),
      ...questions.slice(0, MOST_QUESTIONS),
    ];
    if (trying?.step) {
      cards.push({ about: "moment", id: trying.id, label: "Your step this week", title: trying.step, text: "In a few days I'll ask how it went.", action: null, teenIds: idsOf(trying.teens) });
    }
    const unseen = patterns.find((p) => p.answer === null);
    if (unseen) cards.push({ about: "pattern", id: unseen.key, label: "Do you recognise this?", title: unseen.title, text: unseen.text, action: "Tell me what you think", teenIds: unseen.teenIds });
    return { paused: false, cards };
  },
});
