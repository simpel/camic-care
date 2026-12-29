import { type Moment, prisma } from "@camic/db";
import { z } from "zod";
import { defineTool } from "../tool.ts";

const MomentOut = z.object({
  id: z.string(),
  title: z.string(),
  whatHappened: z.string(),
  firstFeeling: z.string().nullable(),
  otherAngle: z.string().nullable(),
  step: z.string().nullable().describe("What the parent chose to do about it"),
  happenedOn: z.iso.date(),
});

const toOut = (m: Moment) => ({ ...m, happenedOn: m.happenedOn.toISOString().slice(0, 10) });

export const momentsList = defineTool({
  name: "moments_list",
  description: "Lists the situations with their teen that the parent has saved, newest first.",
  access: { channels: ["app", "third_party"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({ limit: z.int().min(1).max(100).default(50), before: z.string().optional().describe("Id of the last moment on the previous page") }),
  output: z.object({ moments: z.array(MomentOut) }),
  async run({ limit, before }, { profileId }) {
    const moments = await prisma.moment.findMany({
      where: { profileId },
      orderBy: [{ happenedOn: "desc" }, { id: "desc" }],
      take: limit,
      ...(before && { cursor: { id: before }, skip: 1 }),
    });
    return { moments: moments.map(toOut) };
  },
});

export const momentsAdd = defineTool({
  name: "moments_add",
  description: "Saves a situation with their teen, in the parent's own words. Don't interpret, diagnose or add to what they said.",
  access: { channels: ["app", "third_party"], roles: ["parent"], markets: "all" },
  readOnly: false,
  input: z.object({
    title: z.string().trim().min(1).max(120).describe("A few words that name the situation"),
    whatHappened: z.string().trim().min(1).max(5000),
    firstFeeling: z.string().trim().min(1).max(1000).optional().describe("How it felt to the parent at first"),
    otherAngle: z.string().trim().min(1).max(2000).optional().describe("Another way to see it that the parent came to"),
    happenedOn: z.iso.date().describe("The day it happened, as YYYY-MM-DD"),
  }),
  output: z.object({ moment: MomentOut }),
  async run(input, { profileId }) {
    const moment = await prisma.moment.create({ data: { ...input, happenedOn: new Date(input.happenedOn), profileId } });
    return { moment: toOut(moment) };
  },
});
