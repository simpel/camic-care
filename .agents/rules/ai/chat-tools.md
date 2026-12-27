---
trigger: glob
glob: packages/ai/src/chat/**
description: "@repo/ai chat conventions — the OpenUI reply contract, where a rule belongs (system prompt vs tool description), when to merge near-duplicate tools, and chat's output-token ceiling. Session confinement and the suggestion gate are split into sibling files. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---
# @repo/ai — chat tools & prompt

- **A main-chat reply is a program, not prose** (OpenUI Lang). What it can draw is defined once in
  `src/chat/openui/components.ts`; the prompt is built from that, and `apps/web`'s
  `reply-library.tsx` attaches a renderer to each entry. To let the chat show something new, add a
  component there, a renderer, and a loader in `blocks.ts` if it shows data. Don't add a tool that
  only exists to draw something.
- **A component that shows someone's data takes no values.** The model names what to show
  (`MoodTrend(14)`); `blocks.ts` loads it for the signed-in person. That is what makes a wrong
  number impossible.
- **Read a stored reply with `replyToPlainText`** before summarizing it, searching it or sending it
  to a model. `textFromMessageParts` already does.
- **The opening never suggests a technique, an exercise or a session** (`opening.ts`). It starts a
  conversation. Unprompted offers belong to the decision layer (`jitai.md`), asked-for ones to
  `techniques_search` plus `SessionSuggestion`.
- Practice sessions don't use OpenUI. They are plain text plus the tools in `session-tools.ts`,
  some of which only draw something and end the turn.
- **A tool description is prompt, re-sent on every turn and every tool-loop step.** The system
  prompt owns policy across tools and reply shape; a component's description owns when to use it; a
  tool's description owns what its arguments mean. Put each rule in exactly one place.
- **Prefer one tool with a discriminated parameter over near-duplicate tools.**
  `checkins_review({view})`, `goals_manage({action})`, and
  `sessions_history({id?})` each replaced two-to-four tools that differed only
  in the shape they returned or the verb they applied. Fewer, clearly distinct
  tools are easier for the model to choose between than many similar ones.
- `MAX_OUTPUT_TOKENS.chat` covers reasoning tokens as well as the answer on a
  reasoning model, which is why it's loose (and why chat sets
  `reasoningEffort`/`textVerbosity` low via `getProviderOptions`). A reply
  that stops mid-sentence means `finishReason: "length"`, not a bug in the
  stream — the chat route flags it on the message metadata and the client
  offers to continue.

- **Session threads and injected context** (why no tool may start a session, the `contextBrief` bridge, `sanitizeInjectedText` at the leaf) are split into [`.agents/rules/ai/session-context.md`](../../.agents/rules/ai/session-context.md), and **the decision layer** into [`.agents/rules/ai/jitai.md`](../../.agents/rules/ai/jitai.md) — this file grew past the ~10,000-character re-split threshold in root `AGENTS.md`. `packages/ai/AGENTS.md` imports both for Claude Code; Antigravity loads them glob-scoped to `packages/ai/src/chat/**`.
