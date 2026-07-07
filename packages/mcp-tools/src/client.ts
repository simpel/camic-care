export type ApiFetch = (path: string, init?: RequestInit) => Promise<Response>

export interface IdentityOptions {
  accessToken?: string
  webBaseUrl?: string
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
