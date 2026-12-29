import { type Goal, type GoalRating, prisma } from "@camic/db";
import { z } from "zod";
import { ToolError, defineTool } from "../tool.ts";

const Rating = z.object({ value: z.int(), ratedAt: z.iso.datetime() });
const GoalOut = z.object({ id: z.string(), title: z.string(), createdAt: z.iso.datetime(), ratings: z.array(Rating).describe("Oldest first") });

const toRating = (r: GoalRating) => ({ value: r.value, ratedAt: r.ratedAt.toISOString() });
const toOut = (g: Goal & { ratings: GoalRating[] }) => ({ ...g, createdAt: g.createdAt.toISOString(), ratings: g.ratings.map(toRating) });

const withRatings = { ratings: { orderBy: { ratedAt: "asc" } } } as const;

export const goalsList = defineTool({
  name: "goals_list",
  description: "Lists the parent's open goals and how they have rated their progress over time, 0 to 10.",
  access: { channels: ["app", "third_party"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: z.object({ goals: z.array(GoalOut) }),
  async run(_input, { profileId }) {
    const goals = await prisma.goal.findMany({ where: { profileId, closedAt: null }, orderBy: { createdAt: "asc" }, include: withRatings });
    return { goals: goals.map(toOut) };
  },
});

export const goalsCreate = defineTool({
  name: "goals_create",
  description: "Adds a goal about what the parent wants to do, not about how the teen should behave.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: false,
  input: z.object({ title: z.string().trim().min(1).max(200) }),
  output: z.object({ goal: GoalOut }),
  async run({ title }, { profileId }) {
    return { goal: toOut(await prisma.goal.create({ data: { profileId, title }, include: withRatings })) };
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
      goal: toOut(await prisma.goal.update({ where: { id: goalId }, data: { ratings: { create: { value } } }, include: withRatings })),
    };
  },
});
