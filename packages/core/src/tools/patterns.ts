import { prisma } from "@camic/db";
import { z } from "zod";
import { findPatterns } from "../patterns.ts";
import { type Access, ToolError, defineTool } from "../tool.ts";
import { TeenIds } from "./teens.ts";

const access: Access = { channels: ["app"], roles: ["parent"], markets: "all" };

const Answer = z.enum(["yes", "partly", "no"]);

export const patternsList = defineTool({
  name: "patterns_list",
  description: "What keeps coming back in the moments the parent has saved, with what it is counted from. Never a fact about the teen.",
  access,
  readOnly: true,
  input: z.object({}),
  output: z.object({
    patterns: z.array(z.object({ key: z.string(), title: z.string(), text: z.string(), teenIds: TeenIds, answer: Answer.nullable().describe("Whether the parent recognises it. Null when they haven't said") })),
  }),
  run: async (_input, { profileId }) => ({ patterns: await findPatterns(profileId) }),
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
