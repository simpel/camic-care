import { prisma } from "@camic/db";
import { z } from "zod";
import { MARKETS } from "../markets.ts";
import { defineTool } from "../tool.ts";

const ProfileOut = z.object({ role: z.enum(["parent", "teen"]), market: z.enum(MARKETS).nullable(), aiAgreed: z.boolean().describe("Whether what they write may be sent to an AI provider") });

export const profileGet = defineTool({
  name: "profile_get",
  description: "Whether the account belongs to a parent or a teen, their country, and whether they have agreed to AI.",
  access: { channels: ["app"], roles: ["parent", "teen"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: ProfileOut,
  run: async (_input, { role, market, aiAgreed }) => ({ role, market, aiAgreed }),
});

export const profileUpdate = defineTool({
  name: "profile_update",
  description: "Sets the country, which decides the help lines and tools, or whether they agree that what they write is sent to an AI provider.",
  access: { channels: ["app"], roles: ["parent", "teen"], markets: "all" },
  readOnly: false,
  input: z.object({ market: z.enum(MARKETS).optional(), aiAgreed: z.boolean().optional() }),
  output: ProfileOut,
  async run({ market, aiAgreed }, caller) {
    // Agreeing again keeps the first date.
    const agreed = aiAgreed === undefined || aiAgreed === caller.aiAgreed ? {} : { aiAgreedAt: aiAgreed ? new Date() : null };
    await prisma.profile.update({ where: { id: caller.profileId }, data: { market, ...agreed } });
    return { role: caller.role, market: market ?? caller.market, aiAgreed: aiAgreed ?? caller.aiAgreed };
  },
});
