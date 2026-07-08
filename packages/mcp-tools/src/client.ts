export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>

export interface IdentityOptions {
  accessToken?: string
  webBaseUrl?: string
}

// Appended to every guided tool's DESCRIPTION. Claude clients (especially
// Haiku) tend to render "guided session" tools as an interactive artifact /
// widget. Artifacts run in a sandboxed iframe with NO access to this MCP and
// no cross-origin fetch, so any such widget fails with "Failed to fetch". This
// line steers the model to run the tool inline instead. One source of truth —
// injected via withDeliveryGuidance() at registration, not duplicated per tool.
export const NO_ARTIFACT_GUIDANCE =
  " IMPORTANT: Run this tool inline and deliver its output as plain chat messages, guiding the user turn by turn. Do NOT build an interactive artifact, widget, canvas, form, or embedded app to run it — artifacts cannot reach this MCP and will fail."

// Prepended to the returned session guide so the assistant presents it
// conversationally rather than trying to wrap it in a UI.
export const PROMPT_DELIVERY_NOTE =
  "> **How to use this guide:** Work through it together in the conversation, one step at a time, as chat messages — not as a form or interactive app.\n\n"

export function withDeliveryGuidance(description: string): string {
  return description + NO_ARTIFACT_GUIDANCE
}

export function buildHeaders(identity?: IdentityOptions): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (identity?.accessToken) headers['Authorization'] = `Bearer ${identity.accessToken}`
  return headers
}

export function buildAuthRequiredMessage(toolName: string, webBaseUrl?: string): string {
  const loginUrl = `${webBaseUrl ?? 'https://therapy.joelsanden.se'}/connect`
  return `## Sign in to use ${toolName}

To run **${toolName}** you need a Therapy MCP account. Sign in first, then come back — Claude will pick up where you left off.

👉 **[Sign in to Therapy MCP](${loginUrl})**

---

**What Therapy MCP stores, and why**

| What | Why |
|------|-----|
| A session token (30-day expiry) | Identifies your account across conversations |
| Which tools you used, and when | Tracks progress and avoids repeating unhelpful approaches |
| Self-reported mood ratings you choose to share | Powers the progress check-in feature |

**What we never store:** the content of your conversations with Claude or anything you type into prompts.

**To delete your data:** visit account settings after signing in, or email me@joelsanden.se.`
}
