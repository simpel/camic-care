import { type GoalRating, type Prisma, prisma } from "@camic/db";
import { z } from "zod";
import { maskOf } from "../chat/teens.ts";
import { PictureOut, makePicturesSoon, pictureOf } from "../pictures/index.ts";
import { ToolError, defineTool } from "../tool.ts";
import { FollowUpOut, latestFollowUp } from "./followUp.ts";
import { TeenIds, idsOf, ownTeens } from "./teens.ts";

const Rating = z.object({ value: z.int(), ratedAt: z.iso.datetime() });
export const GoalOut = z.object({
  id: z.string(),
  title: z.string(),
  step: z.string().nullable().describe("What one step closer looks like to the parent"),
  createdAt: z.iso.datetime(),
  done: z.boolean().describe("Ticked off, and waiting for the parent to say how it went"),
  ratings: z.array(Rating).describe("Oldest first"),
  teenIds: TeenIds,
  picture: PictureOut,
  followUp: FollowUpOut.nullable().describe("How it went the last time they talked it through"),
});

export const goalWithAll = { ratings: { orderBy: { ratedAt: "asc" } }, teens: true, followUps: latestFollowUp } as const;
type Full = Prisma.GoalGetPayload<{ include: typeof goalWithAll }>;

const toRating = (r: GoalRating) => ({ value: r.value, ratedAt: r.ratedAt.toISOString() });
export const goalToOut = ({ id, title, step, thing, createdAt, doneAt, ratings, teens, followUps }: Full) => ({
  id,
  title,
  step,
  createdAt: createdAt.toISOString(),
  done: doneAt !== null,
  ratings: ratings.map(toRating),
  teenIds: idsOf(teens),
  picture: pictureOf(thing, title),
  followUp: followUps[0] ?? null,
});

export const goalsList = defineTool({
  name: "goals_list",
  description: "Lists the parent's open goals and how they have rated their progress over time, 0 to 10.",
  access: { channels: ["app", "third_party"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: z.object({ goals: z.array(GoalOut) }),
  async run(_input, { profileId }) {
    const goals = await prisma.goal.findMany({ where: { profileId, closedAt: null }, orderBy: { createdAt: "asc" }, include: goalWithAll });
    return { goals: goals.map(goalToOut) };
  },
});

export const goalsCreate = defineTool({
  name: "goals_create",
  description: "Adds a goal about what the parent wants to do, not about how the teen should behave.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: false,
  input: z.object({ title: z.string().trim().min(1).max(200), teenIds: TeenIds.default([]) }),
  output: z.object({ goal: GoalOut }),
  async run({ title, teenIds }, { profileId, aiAgreed }) {
    const teens = await ownTeens(teenIds, profileId);
    const goal = await prisma.goal.create({ data: { profileId, title, teens }, include: goalWithAll });
    if (aiAgreed) makePicturesSoon(profileId, await maskOf(profileId));
    return { goal: goalToOut(goal) };
  },
});

export const goalsRate = defineTool({
  name: "goals_rate",
  description: "Saves how close the parent feels to one of their goals right now. The number has to come from them.",
  access: { channels: ["app", "third_party"], roles: ["parent"], markets: "all" },
  readOnly: false,
  input: z.object({ goalId: z.string(), value: z.int().min(0).max(10).describe("0 is not at all, 10 is all the way there") }),
  output: z.object({ goal: GoalOut }),
  async run({ goalId, value }, { profileId }) {
    const goal = await prisma.goal.findFirst({ where: { id: goalId, profileId, closedAt: null } });
    if (!goal) throw new ToolError("not_found", "There is no open goal with that id.");
    return {
      goal: goalToOut(await prisma.goal.update({ where: { id: goalId }, data: { ratings: { create: { value } } }, include: goalWithAll })),
    };
  },
});

export const goalsTick = defineTool({
  name: "goals_tick",
  description: "Ticks off one of the parent's goals, or takes the tick away. After that, chats_follow_up asks how it went.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: false,
  input: z.object({ goalId: z.string(), done: z.boolean() }),
  output: z.object({ goal: GoalOut }),
  async run({ goalId, done }, { profileId }) {
    const goal = await prisma.goal.findFirst({ where: { id: goalId, profileId, closedAt: null } });
    if (!goal) throw new ToolError("not_found", "There is no open goal with that id.");
    return { goal: goalToOut(await prisma.goal.update({ where: { id: goalId }, data: { doneAt: done ? (goal.doneAt ?? new Date()) : null }, include: goalWithAll })) };
  },
});
