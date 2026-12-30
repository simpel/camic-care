import { type Prisma, prisma } from "@camic/db";
import { z } from "zod";
import { maskOf } from "../chat/teens.ts";
import { sortMoments } from "../patterns.ts";
import { PictureOut, makePicturesSoon, pictureOf } from "../pictures/index.ts";
import { defineTool } from "../tool.ts";
import { FollowUpOut, latestFollowUp } from "./followUp.ts";
import { TeenIds, idsOf, ownTeens } from "./teens.ts";

const MomentOut = z.object({
  id: z.string(),
  title: z.string(),
  whatHappened: z.string(),
  firstFeeling: z.string().nullable(),
  otherAngle: z.string().nullable(),
  step: z.string().nullable().describe("What the parent chose to do about it"),
  happenedOn: z.iso.date(),
  teenIds: TeenIds,
  picture: PictureOut,
  followUp: FollowUpOut.nullable().describe("How things have been since, when the parent has said"),
  chatIds: z.array(z.string()).describe("The chats about it, oldest first"),
});

const withAll = { teens: true, followUps: latestFollowUp, chats: { select: { id: true }, orderBy: { createdAt: "asc" } } } as const;
type Full = Prisma.MomentGetPayload<{ include: typeof withAll }>;

const toOut = ({ teens, followUps, chats, ...m }: Full) => ({
  ...m,
  happenedOn: m.happenedOn.toISOString().slice(0, 10),
  teenIds: idsOf(teens),
  picture: pictureOf(m.thing, m.title, m.whatHappened),
  followUp: followUps[0] ?? null,
  chatIds: idsOf(chats),
});

export const momentsList = defineTool({
  name: "moments_list",
  description: "Lists the situations with their teens that the parent has saved, newest first.",
  access: { channels: ["app", "third_party"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({ limit: z.int().min(1).max(100).default(50), before: z.string().optional().describe("Id of the last moment on the previous page"), teenId: z.string().optional().describe("Only the ones about this teen") }),
  output: z.object({ moments: z.array(MomentOut) }),
  async run({ limit, before, teenId }, { profileId }) {
    const moments = await prisma.moment.findMany({
      where: { profileId, ...(teenId && { teens: { some: { id: teenId } } }) },
      include: withAll,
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
    teenIds: TeenIds.default([]),
  }),
  output: z.object({ moment: MomentOut }),
  async run({ teenIds, ...input }, { profileId, aiAgreed }) {
    const teens = await ownTeens(teenIds, profileId);
    const moment = await prisma.moment.create({ data: { ...input, happenedOn: new Date(input.happenedOn), profileId, teens }, include: withAll });
    if (aiAgreed) {
      const mask = await maskOf(profileId);
      await sortMoments(profileId, mask);
      makePicturesSoon(profileId, mask);
    }
    return { moment: toOut(moment) };
  },
});
