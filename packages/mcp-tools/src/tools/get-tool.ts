import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApiFetch } from "../client.js";

interface ToolDetail {
  id: string;
  name: string;
  schoolName: string | null;
  headline: string | null;
  concept: string | null;
  howItWorks: string | null;
  whenToUse: string[];
  useCases: string[];
  notSuitableWhen: string | null;
  intensity: string | null;
  sessionPhase: string | null;
  examplePrompts: string[];
  parameters: Array<{
    name: string;
    label: string;
    description: string | null;
    required: number;
  }>;
}

export function registerGetToolTool(server: McpServer, apiFetch: ApiFetch): void {
  server.tool(
    "get-tool",
    "Returns detailed information about a specific therapeutic tool — description, when to use it, parameters, and example prompts. " +
      "Use this before invoking a tool to orient the user, or when they ask about a specific method in detail.",
    {
      toolId: z
        .string()
        .describe("Kebab-case tool ID, e.g. 'reframing', 'body-scan', 'radical-acceptance'"),
    },
    async ({ toolId }) => {
      const response = await apiFetch(`/tools/${toolId}`);
      if (response.status === 404) {
        return {
          content: [{ type: "text", text: `Tool "${toolId}" not found. Use list-tools to see available tools.` }],
          isError: true,
        };
      }
      if (!response.ok) {
        return {
          content: [{ type: "text", text: `Could not retrieve tool "${toolId}".` }],
          isError: true,
        };
      }

      const t = (await response.json()) as ToolDetail;
      const lines: string[] = [];

      lines.push(`# ${t.name}`);
      if (t.schoolName) lines.push(`**School:** ${t.schoolName}`);
      if (t.intensity) lines.push(`**Intensity:** ${t.intensity}`);
      if (t.sessionPhase) lines.push(`**Session phase:** ${t.sessionPhase}`);
      lines.push("");

      if (t.headline) {
        lines.push(t.headline);
        lines.push("");
      }

      if (t.concept) {
        lines.push("## Concept");
        lines.push(t.concept);
        lines.push("");
      }

      if (t.howItWorks) {
        lines.push("## How it works");
        lines.push(t.howItWorks);
        lines.push("");
      }

      if (t.whenToUse.length > 0) {
        lines.push("## When to use");
        t.whenToUse.forEach((w) => lines.push(`- ${w}`));
        lines.push("");
      }

      if (t.useCases.length > 0) {
        lines.push("## Use cases");
        t.useCases.forEach((u) => lines.push(`- ${u}`));
        lines.push("");
      }

      if (t.notSuitableWhen) {
        lines.push("## Not suitable when");
        lines.push(t.notSuitableWhen);
        lines.push("");
      }

      if (t.parameters.length > 0) {
        lines.push("## Parameters");
        for (const p of t.parameters) {
          const req = p.required ? " *(required)*" : " *(optional)*";
          const desc = p.description ? `: ${p.description}` : "";
          lines.push(`- **${p.label}** (\`${p.name}\`)${req}${desc}`);
        }
        lines.push("");
      }

      if (t.examplePrompts.length > 0) {
        lines.push("## Example prompts");
        t.examplePrompts.forEach((p) => lines.push(`- "${p}"`));
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
