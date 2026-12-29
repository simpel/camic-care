import { prisma } from "@camic/db";
import { z } from "zod";
import { MARKETS } from "../markets.ts";
import { defineTool } from "../tool.ts";

const ProfileOut = z.object({ role: z.enum(["parent", "teen"]), market: z.enum(MARKETS).nullable() });

export const profileGet = defineTool({
  name: "profile_get",
  description: "Whether the account belongs to a parent or a teen, and their country.",
  access: { channels: ["app"], roles: ["parent", "teen"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: ProfileOut,
  run: async (_input, { role, market }) => ({ role, market }),
});

export const profileUpdate = defineTool({
  name: "profile_update",
  description: "Sets the country, which decides the help lines and which tools are available.",
  access: { channels: ["app"], roles: ["parent", "teen"], markets: "all" },
  readOnly: false,
  input: z.object({ market: z.enum(MARKETS) }),
  output: ProfileOut,
  async run({ market }, { profileId, role }) {
    await prisma.profile.update({ where: { id: profileId }, data: { market } });
    return { role, market };
  },
});
