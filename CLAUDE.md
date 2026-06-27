# Therapy — Claude Code Guidelines

## Adding new tools

When you add a new MCP tool, you must also document it on the start page (`apps/web/src/App.tsx`).

Add an entry to the `tools` array with:

- **`id`** — kebab-case identifier matching the tool's registered name
- **`name`** — human-readable display name
- **`description`** — one sentence describing what the tool does
- **`examplePrompt`** — a concrete example prompt the user can copy-paste to try the tool

Example:

```ts
{
  id: "send-email",
  name: "Send Email",
  description: "Sends an email on your behalf via your connected mail account.",
  examplePrompt: "Send a meeting summary to alice@example.com",
}
```

The tools section on the start page is the primary discovery surface for users, so every tool must appear there before it ships.
