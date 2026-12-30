import { z } from "zod";
import type { Market } from "./markets.ts";
import type { DangerKind } from "./safety/detect.ts";
import { Help } from "./safety/help.ts";

export type Role = "parent" | "teen";

/** Which client is calling: our own iPhone app, or someone else's, such as Claude. Read from the signed token. */
export type Channel = "app" | "third_party";

export type Caller = { profileId: string; role: Role; market: Market | null; channel: Channel; /** They have agreed that what they write goes to an AI provider. */ aiAgreed: boolean };

/** Who may use a tool. Every part has to be spelled out: a tool can't be opened by forgetting something. */
export type Access = {
  channels: readonly [Channel, ...Channel[]];
  roles: readonly [Role, ...Role[]];
  /** "all" includes people who haven't chosen a country yet. */
  markets: "all" | readonly [Market, ...Market[]];
};

type Definition<I extends z.ZodObject, O extends z.ZodObject> = {
  name: string;
  /** Read by the AI that picks tools, and by people in the API docs. */
  description: string;
  access: Access;
  /** True when the tool changes nothing. */
  readOnly: boolean;
  /** Part of an AI chat. Those stop for every kind of danger, also the ones other tools only show help for. */
  isChat?: true;
  input: I;
  output: O;
  run: (input: z.output<I>, caller: Caller) => Promise<z.input<O>>;
};

/** A tool as the services see it, with input and output checked by its own schemas. */
export type Tool = Omit<Definition<z.ZodObject, z.ZodObject>, "run"> & {
  run: (input: unknown, caller: Caller) => Promise<Record<string, unknown>>;
};

export function defineTool<I extends z.ZodObject, O extends z.ZodObject>(definition: Definition<I, O>): Tool {
  return {
    ...definition,
    async run(raw, caller) {
      const input = definition.input.safeParse(raw);
      if (!input.success) throw new ToolError("invalid_input", z.prettifyError(input.error));
      return definition.output.parse(await definition.run(input.data, caller));
    },
  };
}

export function canUse(tool: Tool, caller: Caller): boolean {
  const { channels, roles, markets } = tool.access;
  return (
    channels.includes(caller.channel) &&
    roles.includes(caller.role) &&
    (markets === "all" || (caller.market !== null && markets.includes(caller.market)))
  );
}

/**
 * What every tool answers with, on both services.
 * - ok: it ran. Help may still come with it, and must be shown.
 * - help: it did not run and nothing was saved. Show the help and stop the conversation.
 */
export type ToolResult = { status: "ok"; data: Record<string, unknown>; help?: Help } | { status: "help"; help: Help };

export const resultSchema = (tool: Tool) =>
  z.object({ status: z.enum(["ok", "help"]), data: tool.output.optional(), help: Help.optional() });

export class ToolError extends Error {
  readonly code: "unknown_tool" | "invalid_input" | "not_found" | "limit_reached";
  constructor(code: ToolError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

/** Thrown by a tool that finds danger the phrase list missed. callTool turns it into help. */
export class DangerFound extends Error {
  readonly kinds: DangerKind[];
  constructor(kinds: DangerKind[]) {
    super("Danger was found.");
    this.kinds = kinds;
  }
}
