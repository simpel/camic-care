import { prisma } from "@camic/db";
import { z } from "zod";
import { SOURCES, Source } from "../chat/sources.ts";
import { findLearned } from "../learned.ts";
import { findPatterns, findUnderneath } from "../patterns.ts";
import { PictureOut } from "../pictures/index.ts";
import { type Access, ToolError, defineTool } from "../tool.ts";
import { TeenIds } from "./teens.ts";

const access: Access = { channels: ["app"], roles: ["parent"], markets: "all" };

const Answer = z.enum(["yes", "partly", "no"]);

const MomentIds = z.array(z.string()).describe("The moments it is counted from, newest first");

export const PatternOut = z.object({
  key: z.string(),
  title: z.string(),
  text: z.string(),
  teenIds: TeenIds,
  momentIds: MomentIds,
  picture: PictureOut,
  answer: Answer.nullable().describe("Whether the parent recognises it. Null when they haven't said"),
});

export const LearnedOut = z.object({
  key: z.string(),
  title: z.string(),
  text: z.string(),
  advice: z.string(),
  why: Source.describe("Where the advice comes from"),
  teenIds: TeenIds,
  isGoal: z.boolean().describe("The parent has made this advice a goal already"),
});

export const learnedBy = async (profileId: string) => (await findLearned(profileId)).map(({ source, ...rest }) => ({ ...rest, why: SOURCES[source] }));

export const patternsList = defineTool({
  name: "patterns_list",
  description: "What keeps coming back in the moments the parent has saved, and what they have found underneath, with what it is counted from. Never a fact about the teen.",
  access,
  readOnly: true,
  input: z.object({}),
  output: z.object({
    patterns: z.array(PatternOut),
    underneath: z.array(z.object({ teenIds: TeenIds, count: z.int(), reasons: z.array(z.object({ title: z.string(), count: z.int(), momentIds: MomentIds })) })),
  }),
  async run(_input, { profileId }) {
    const [patterns, underneath] = await Promise.all([findPatterns(profileId), findUnderneath(profileId)]);
    return { patterns, underneath };
  },
});

export const patternsAnswer = defineTool({
  name: "patterns_answer",
  description: "Saves whether the parent recognises a pattern. After a no it goes away, until there are clearly more moments behind it.",
  access,
  readOnly: false,
  input: z.object({ key: z.string(), answer: Answer }),
  output: z.object({ saved: z.boolean() }),
  async run({ key, answer }, { profileId }) {
    const pattern = (await findPatterns(profileId)).find((p) => p.key === key);
    if (!pattern) throw new ToolError("not_found", "There is no pattern with that key.");
    const { count, teenIds } = pattern;
    const said = { answer, count };
    await prisma.patternAnswer.upsert({ where: { profileId_key: { profileId, key } }, create: { profileId, key, teenId: teenIds[0], ...said }, update: said });
    return { saved: true };
  },
});

export const learnedList = defineTool({
  name: "learned_list",
  description: "What the parent has said helped at least twice, with advice that follows from it. The words are fixed and each piece of advice has a source.",
  access,
  readOnly: true,
  input: z.object({}),
  output: z.object({ learned: z.array(LearnedOut) }),
  run: async (_input, { profileId }) => ({ learned: await learnedBy(profileId) }),
});
