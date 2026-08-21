---
trigger: glob
glob: packages/ai/src/chat/**
description: "@repo/ai chat conventions — the short-replies-plus-buttons contract, where a rule belongs (system prompt vs tool description), when to merge near-duplicate tools, and chat's output-token ceiling. Session confinement and the suggestion gate are split into sibling files. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---
# @repo/ai — chat tools & prompt

- The in-app chat is **short replies + buttons**, and `src/chat/` is where
  that is enforced: `system-prompt.ts` caps a turn at a few sentences and
  bans multi-section plans, and `present_choices` / `request_mood_rating` in
  `tools.ts` exist only so the model can hand the UI something to render as
  buttons (they fetch nothing, and have no MCP counterpart — see
  `apps/web/src/features/chat/chat-client.tsx` for how each is drawn). When adding
  chat behaviour, prefer a tool the UI can render over another paragraph of
  prompt telling the model to describe something. Reply-shape rules are
  app-specific and deliberately *not* mirrored into `@repo/mcp`'s
  instructions — an external MCP client has no buttons.
- **A tool description is prompt, and it is re-sent on every turn *and* every
  tool-loop step.** So the split is: `system-prompt.ts` owns cross-tool policy
  and reply shape (which tools are mutually exclusive, that `present_choices`
  renders as buttons, that its `question` carries the whole turn), and a tool's
  own `description` owns only what that call's arguments mean and constraints
  nothing else can state. The two used to say the same things, which doubled
  the cost of every rule; deduplicating them cut the main thread's tool
  descriptions by ~30% with no instruction dropped. When you add a rule, put it
  in exactly one of the two. `packages/ai/scripts/` has no measuring tool for
  this — grep the `description:` blocks if you need the current weight.
- **Prefer one tool with a discriminated parameter over near-duplicate tools.**
  `checkins_review({view})`, `goals_manage({action})`, and
  `sessions_history({id?})` each replaced two-to-four tools that differed only
  in the shape they returned or the verb they applied. Fewer, clearly distinct
  tools are easier for the model to choose between than many similar ones.
  The UI can follow: chat cards dispatch on a card id resolved from the tool
  part, not on the tool name — see `packages/ui/AGENTS.md`. **A tool whose
  views render as different cards must discriminate on its input**, since the
  card mounts before any output exists.
- `MAX_OUTPUT_TOKENS.chat` covers reasoning tokens as well as the answer on a
  reasoning model, which is why it's loose (and why chat sets
  `reasoningEffort`/`textVerbosity` low via `getProviderOptions`). A reply
  that stops mid-sentence means `finishReason: "length"`, not a bug in the
  stream — the chat route flags it on the message metadata and the client
  offers to continue.

- **Session threads and injected context** (why no tool may start a session, the `context`/`contextBrief` bridge, `sanitizeInjectedText` at the leaf) are split into [`.agents/rules/ai/session-context.md`](../../.agents/rules/ai/session-context.md), and **proactive suggestions and the gate** into [`.agents/rules/ai/suggestion-gate.md`](../../.agents/rules/ai/suggestion-gate.md) — this file grew past the ~10,000-character re-split threshold in root `AGENTS.md`. `packages/ai/AGENTS.md` imports both for Claude Code; Antigravity loads them glob-scoped to `packages/ai/src/chat/**`.
