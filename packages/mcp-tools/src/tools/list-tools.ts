import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApiFetch } from "../client.js";

interface ToolSummary {
  id: string;
  name: string;
  schoolId: string | null;
  schoolName: string | null;
  schoolSlug: string | null;
  headline: string | null;
  intensity: string | null;
  sessionPhase: string | null;
}

export function registerListToolsTool(server: McpServer, apiFetch: ApiFetch): void {
  server.tool(
    "list-tools",
    "Returns the full catalogue of available therapeutic tools — names, schools, and brief descriptions. " +
      "Use this tool when the user asks what tools are available, wants to browse by type, or when the therapy-orchestrator needs to reference the tool list.",
    {},
    async () => {
      const response = await apiFetch('/tools');
      if (!response.ok) {
        return {
          content: [{ type: "text", text: "Could not retrieve tool list." }],
          isError: true,
        };
      }

      const { tools } = (await response.json()) as { tools: ToolSummary[] };

      const bySchool = new Map<string, { school: string; tools: ToolSummary[] }>();
      const noSchool: ToolSummary[] = [];

      for (const t of tools) {
        if (!t.schoolName) {
          noSchool.push(t);
          continue;
        }
        const key = t.schoolId ?? t.schoolName;
        if (!bySchool.has(key)) bySchool.set(key, { school: t.schoolName, tools: [] });
        bySchool.get(key)!.tools.push(t);
      }

      const lines: string[] = ["# Available Therapeutic Tools\n"];

      for (const { school, tools: schoolTools } of bySchool.values()) {
        lines.push(`## ${school}`);
        for (const t of schoolTools) {
          const desc = t.headline ? ` — ${t.headline}` : "";
          lines.push(`- **${t.name}** (\`${t.id}\`)${desc}`);
        }
        lines.push("");
      }

      if (noSchool.length > 0) {
        lines.push("## Meta");
        for (const t of noSchool) {
          const desc = t.headline ? ` — ${t.headline}` : "";
          lines.push(`- **${t.name}** (\`${t.id}\`)${desc}`);
        }
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
