import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { IdentityOptions } from "../client.js";

export function registerPrivacyPolicyTool(server: McpServer, identity?: IdentityOptions): void {
  server.tool(
    "privacy-policy",
    "Returns a plain-language summary of what data this service stores and what it does not. " +
      "Call this whenever the user asks about privacy, data storage, what is recorded, or how their information is used.",
    {},
    async () => {
      const privacyUrl = `${identity?.webBaseUrl ?? "https://therapy.joelsanden.se"}/privacy`;

      const text = [
        "## What we store",
        "- **Which tools you used and when** — e.g. \"Cognitive Reframing, 14 Jan 2025\"",
        "- **Topic category** — a coarse label like \"anxiety\" or \"work-stress\" inferred from what you described. Not a transcript.",
        "- **Helpfulness rating and mood scores** — only if you answer when Claude asks (1–5 rating, optional 1–10 mood). Used to improve future recommendations.",
        "- **Which therapeutic school each tool belongs to** — used to avoid mixing incompatible approaches.",
        "- **Session timestamps** — shown in your history dashboard.",
        "",
        "## What we do not store",
        "- ✗ **The content of your sessions** — what you said, what you explored, what the tool returned. None of this is stored. It lives only in Claude's conversation context and disappears when the conversation ends.",
        "- ✗ **Your name** — only your email (for sign-in).",
        "- ✗ **Your location, device, or IP address.**",
        "- ✗ **Third-party tracking** — no analytics, no ad pixels, no data brokers.",
        "- ✗ **AI training data** — nothing you do here is used to train any model.",
        "",
        `Full privacy policy: ${privacyUrl}`,
      ].join("\n");

      return { content: [{ type: "text", text }] };
    }
  );
}
