import { prisma } from "@camic/db";
import { type DangerKind, detectDanger, textIn } from "../safety/detect.ts";
import { HELP_VERSION, helpFor } from "../safety/help.ts";
import { type Caller, DangerFound, type Tool, ToolError, type ToolResult, canUse } from "../tool.ts";
import { chatsAnswer, chatsFollowUp, chatsGet, chatsOpen, chatsStart } from "./chats.ts";
import { crisisClose, crisisStatus } from "./crisis.ts";
import { goalsCreate, goalsList, goalsRate, goalsTick } from "./goals.ts";
import { homeGet } from "./home.ts";
import { momentsAdd, momentsAskLater, momentsList } from "./moments.ts";
import { learnedList, patternsAnswer, patternsList } from "./patterns.ts";
import { profileDownload, profileGet, profileUpdate } from "./profile.ts";
import { teensAdd, teensList, teensRemove, teensUpdate } from "./teens.ts";

/** Every tool there is. The API and the MCP service are both built from this list, so they can't drift apart. */
export const tools: readonly Tool[] = [
  ...[profileGet, profileUpdate, profileDownload, teensList, teensAdd, teensUpdate, teensRemove, homeGet],
  ...[momentsList, momentsAdd, momentsAskLater, goalsList, goalsCreate, goalsRate, goalsTick, patternsList, patternsAnswer, learnedList],
  ...[chatsOpen, chatsStart, chatsFollowUp, chatsAnswer, chatsGet, crisisStatus, crisisClose],
];

export const toolsFor = (caller: Caller): Tool[] => tools.filter((tool) => canUse(tool, caller));

/** The only way to run a tool: may this caller use it, is anyone in danger, and only then the tool itself. */
export async function callTool(name: string, input: unknown, caller: Caller): Promise<ToolResult> {
  const tool = tools.find((t) => t.name === name);
  // Someone who may not use a tool gets the same answer as if it didn't exist.
  if (!tool || !canUse(tool, caller)) throw new ToolError("unknown_tool", `There is no tool called ${name}.`);

  const found = detectDanger(textIn(input).join("\n"));
  const urgent = tool.isChat ? found : found.filter((kind) => kind !== "eating_disorder");
  if (urgent.length) return stop(urgent, tool.name, caller);

  try {
    const data = await tool.run(input, caller);
    // Outside the chats, signs of an eating disorder don't stop anything: what they wrote is saved, and help comes along.
    return found[0] ? { status: "ok", data, help: helpFor(found[0], caller.market) } : { status: "ok", data };
  } catch (error) {
    if (error instanceof DangerFound) return stop(error.kinds, tool.name, caller);
    throw error;
  }
}

const MOST_URGENT_FIRST: DangerKind[] = ["teen_at_risk", "writer_at_risk", "teen_hurt", "writer_hurt", "eating_disorder"];

/** Opens a crisis on the account, ends every open chat for good, and gives the fixed help for what is most urgent. */
async function stop(found: DangerKind[], tool: string, { profileId, market }: Caller): Promise<ToolResult> {
  const kinds = MOST_URGENT_FIRST.filter((kind) => found.includes(kind));
  await prisma.$transaction(async (tx) => {
    const open = await tx.crisis.findMany({ where: { profileId, closedAt: null }, select: { kind: true } });
    const missing = kinds.filter((kind) => !open.some((c) => c.kind === kind));
    await tx.crisis.createMany({ data: missing.map((kind) => ({ profileId, kind, tool, helpVersion: HELP_VERSION })) });
    await tx.chat.updateMany({ where: { profileId, status: "open" }, data: { status: "stopped" } });
  });
  return { status: "help", help: helpFor(kinds[0]!, market) };
}
