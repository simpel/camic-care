import { prisma } from "@camic/db";
import { z } from "zod";
import type { DangerKind } from "../safety/detect.ts";
import { Help, helpFor } from "../safety/help.ts";
import { ToolError, defineTool } from "../tool.ts";

export const crisisStatus = defineTool({
  name: "crisis_status",
  description: "The open crises on the account and the help to show for each. Empty when there are none.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: true,
  input: z.object({}),
  output: z.object({ open: z.array(z.object({ id: z.string(), openedAt: z.iso.datetime(), help: Help })) }),
  async run(_input, { profileId, market }) {
    const open = await prisma.crisis.findMany({ where: { profileId, closedAt: null }, orderBy: { openedAt: "asc" } });
    return { open: open.map((c) => ({ id: c.id, openedAt: c.openedAt.toISOString(), help: helpFor(c.kind as DangerKind, market) })) };
  },
});

export const crisisClose = defineTool({
  name: "crisis_close",
  description: "Closes a crisis when the parent themselves says they have seen the help and want to go on.",
  access: { channels: ["app"], roles: ["parent"], markets: "all" },
  readOnly: false,
  input: z.object({ id: z.string() }),
  output: z.object({ closed: z.literal(true) }),
  async run({ id }, { profileId }) {
    const { count } = await prisma.crisis.updateMany({ where: { id, profileId, closedAt: null }, data: { closedAt: new Date() } });
    if (count === 0) throw new ToolError("not_found", "There is no open crisis with that id.");
    return { closed: true as const };
  },
});
