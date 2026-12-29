import { prisma } from "@camic/db";
import { type DangerKind, detectDanger, textIn } from "../safety/detect.ts";
import { HELP_VERSION, helpFor } from "../safety/help.ts";
import { type Caller, type Tool, ToolError, type ToolResult, canUse } from "../tool.ts";
import { crisisClose, crisisStatus } from "./crisis.ts";
import { goalsCreate, goalsList, goalsRate } from "./goals.ts";
import { momentsAdd, momentsList } from "./moments.ts";
import { profileGet, profileUpdate } from "./profile.ts";

/** Every tool there is. The API and the MCP service are both built from this list, so they can't drift apart. */
export const tools: readonly Tool[] = [profileGet, profileUpdate, momentsList, momentsAdd, goalsList, goalsCreate, goalsRate, crisisStatus, crisisClose];

export const toolsFor = (caller: Caller): Tool[] => tools.filter((tool) => canUse(tool, caller));

/** The only way to run a tool: may this caller use it, is anyone in danger, and only then the tool itself. */
export async function callTool(name: string, input: unknown, caller: Caller): Promise<ToolResult> {
  const tool = tools.find((t) => t.name === name);
  // Someone who may not use a tool gets the same answer as if it didn't exist.
  if (!tool || !canUse(tool, caller)) throw new ToolError("unknown_tool", `There is no tool called ${name}.`);

  const found = detectDanger(textIn(input).join("\n"));
  const urgent = found.filter((kind) => kind !== "eating_disorder");
  if (urgent[0]) {
    await openCrises(urgent, tool.name, caller.profileId);
    return { status: "help", help: helpFor(urgent[0], caller.market) };
  }

  const data = await tool.run(input, caller);
  // An eating disorder is serious but rarely a matter of minutes: what they wrote is saved, and the help comes along.
  return found[0] ? { status: "ok", data, help: helpFor(found[0], caller.market) } : { status: "ok", data };
}

async function openCrises(kinds: DangerKind[], tool: string, profileId: string) {
  const open = await prisma.crisis.findMany({ where: { profileId, closedAt: null, kind: { in: kinds } }, select: { kind: true } });
  const missing = kinds.filter((kind) => !open.some((c) => c.kind === kind));
  await prisma.crisis.createMany({ data: missing.map((kind) => ({ profileId, kind, tool, helpVersion: HELP_VERSION })) });
}
