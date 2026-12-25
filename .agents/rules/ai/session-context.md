---
trigger: glob
glob: packages/ai/src/chat/**
description: "@repo/ai session threads — why no tool may start one, the contextBrief snapshot that is a session's only inbound channel, what the brief's origin changes, and the leaf-level sanitizeInjectedText rule for any re-injected text. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — session threads & injected context

A session thread is deliberately confined: it can fetch nothing, and it sees
nothing of the conversation that opened it. Everything below follows from
that one decision — what has to be pushed in at creation, and how text
written by a person is made safe to push.

- **No tool starts a practice session, and none should be added.** Someone taps a start button and
  the browser posts to `POST /api/sessions`, the only path into `startPracticeSession`. A session
  the model could open is one someone can end up in without agreeing to it. `session_complete` is
  the deliberate asymmetry: closing happens inside the session, with the person present.
- **A session can't fetch anything, so what it needs is pushed in.** `PracticeSession.contextBrief`
  is a snapshot of what the main chat was about, composed by `topic-brief.ts`
  (`buildSessionContextBrief`) after the start response and framed by `buildSessionContextPrompt`.
  An invite brings its own reason instead. Written **once** and never refreshed: the prompt prefix
  stays byte-stable, and a continued session keeps the framing it opened with. Add to the brief,
  not to the session's tools.
- **The first line and the first rating are stored at creation**, not generated, so a session is on
  screen at once and the opening reading is always asked. The model's first turn answers it.
- **Ratings and exercises are saved by the tap** (`/api/practice-ratings`, `/api/exercises`). Never
  make a write depend on the model calling a tool afterwards.
- **The brief's `origin` is load-bearing, not metadata.** `main_chat` means the person is
  saying this right now, so the prompt says build on it and don't re-ask. `technique_page` and
  `invite` are cold starts where the same paragraph is history, and the prompt says ask before
  assuming and drop it if it doesn't fit. An invite only ever reaches someone dormant 7+ days
  (`RECENT_SESSION_SKIP_DAYS`), so its topic is stale by construction — never treat those three
  origins as interchangeable.
- **Anything stored and re-injected as background needs `sanitizeInjectedText`** (`../redact.ts`,
  shared with the intake formulation), and it goes **at the leaf**: each model-written field,
  each stored wrap-up, each check-in tag, each goal label, each verbatim turn — never over the
  assembled block. Two reasons, pulling the same way. The scrub drops lines starting
  `User:`/`Assistant:`, which is the shape of both `buildTranscript`'s output *and* a brief's own
  structural lines, so a pass over an assembly silently eats whole sections the moment someone
  rewords a heading. And labelling after scrubbing is what stops a person writing "Assistant: …"
  inside their own message from fabricating a turn: their forged label is scrubbed as content,
  ours is added afterwards as structure. Sanitize the leaves; trust the structure you built.
- **`textFromMessageParts` (`../summaries`) is the one text extractor** — import it, don't write
  a fourth. There were three, two of them called `textFromParts` while taking *opposite*
  arguments (one a whole message, one its `parts`), and a caller duly passed the wrong one and
  silently got `""`. The `UIMessage` variant in `execute.ts` is `textFromUiMessage`, named for
  what it takes.
