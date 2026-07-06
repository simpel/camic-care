import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApiFetch } from "../client.js";

interface School {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
}

interface ToolSummary {
  id: string;
  name: string;
  headline: string | null;
}

export function registerGetSchoolTool(server: McpServer, apiFetch: ApiFetch): void {
  server.tool(
    "get-school",
    "Returns details about a specific therapeutic school — its description and the tools available within it. " +
      "Use this when the user wants to explore a particular modality or asks what tools exist for a given approach.",
    {
      schoolSlug: z
        .string()
        .describe("School slug, e.g. 'cbt', 'dbt', 'mindfulness', 'psychodynamic'. Use list-schools to find valid slugs."),
    },
    async ({ schoolSlug }) => {
      const response = await apiFetch(`/schools/${schoolSlug}`);
      if (response.status === 404) {
        return {
          content: [{ type: "text", text: `School "${schoolSlug}" not found. Use list-schools to see available schools.` }],
          isError: true,
        };
      }
      if (!response.ok) {
        return {
          content: [{ type: "text", text: `Could not retrieve school "${schoolSlug}".` }],
          isError: true,
        };
      }

      const { school, tools } = (await response.json()) as { school: School; tools: ToolSummary[] };

      const lines: string[] = [];
      lines.push(`# ${school.name}`);
      lines.push("");

      if (school.description) {
        lines.push(school.description);
        lines.push("");
      }

      if (tools.length === 0) {
        lines.push("*No tools available for this school yet.*");
      } else {
        lines.push(`## Available tools (${tools.length})`);
        for (const t of tools) {
          const desc = t.headline ? ` — ${t.headline}` : "";
          lines.push(`- **${t.name}** (\`${t.id}\`)${desc}`);
        }
        lines.push("");
        lines.push("*Use `get-tool` with a tool ID for full details, or invoke the tool directly.*");
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
