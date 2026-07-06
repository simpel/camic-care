import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ApiFetch } from "../client.js";

interface School {
  id: string;
  name: string;
  slug: string | null;
  description: string | null;
}

export function registerListSchoolsTool(server: McpServer, apiFetch: ApiFetch): void {
  server.tool(
    "list-schools",
    "Returns all available therapeutic schools with their names and descriptions. " +
      "Use this when the user wants to explore different therapeutic approaches, asks 'what kind of therapy do you offer', " +
      "or when helping them choose a modality that fits their situation.",
    {},
    async () => {
      const response = await apiFetch('/schools');
      if (!response.ok) {
        return {
          content: [{ type: "text", text: "Could not retrieve schools." }],
          isError: true,
        };
      }

      const { schools } = (await response.json()) as { schools: School[] };

      const lines: string[] = ["# Therapeutic Schools\n"];
      for (const s of schools) {
        lines.push(`## ${s.name}`);
        if (s.description) lines.push(s.description);
        if (s.slug) lines.push(`\n*Use \`get-school\` with id \`${s.slug}\` to see available tools.*`);
        lines.push("");
      }

      return { content: [{ type: "text", text: lines.join("\n") }] };
    }
  );
}
