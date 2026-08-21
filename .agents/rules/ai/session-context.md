---
trigger: glob
glob: packages/ai/src/chat/**
description: "@repo/ai session threads — why no tool may start one, the context/contextBrief bridge that is a session's only inbound channel, what the brief's origin changes, and the leaf-level sanitizeInjectedText rule for any re-injected text. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
---

# @repo/ai — session threads & injected context

A session thread is deliberately confined: it can fetch nothing, and it sees
nothing of the conversation that opened it. Everything below follows from
that one decision — what has to be pushed in at creation, and how text
written by a person is made safe to push.

- **No tool starts a practice session, and none should be added.** Opening a
  session is a write the user performs: they tap a start button on
  `techniques_search`'s card and the browser posts to
  `POST /api/chat/sessions` (`apps/web`), which is the only path into
  `launchSession`/`createSessionThread` from chat. There used to be a
  `sessions_start` tool whose `execute` created the thread, so a session
  existed the moment the model decided one should — including in the same turn
  it asked whether to start one, which is how someone ended up inside a
  session they never agreed to. The model's half is the offer: search, and
  speak to what came back. `session_complete` is the deliberate asymmetry —
  closing happens inside the session, with the user present.
- A session thread sees **nothing** of the conversation that opened it beyond
  its own first message, so `techniques_search`/`techniques_get`'s `context`
  argument is the entire bridge: the model writes it onto the card, the tap
  posts it back, and it becomes part of the persisted opener
  (`techniqueSessionOpener`/`genericSessionOpener`, `@repo/db/queries`). A
  session start also records itself in the main thread
  (`appendSessionStartNotice`) — a tap isn't a model turn, so nothing else
  would persist any trace of it.
- **A session thread can't fetch anything, so what it needs is pushed at creation.** Two things
  cross in: the model's `context` sentence, which becomes part of the persisted opener, and
  `ChatThread.contextBrief` — a snapshot of what the main thread was about when the session
  opened, composed by `topic-brief.ts` (`buildSessionContextBrief`) and framed for the model by
  `buildSessionContextPrompt`. Written **once**, at creation, and never refreshed: it keeps the
  prompt prefix byte-stable across a session's many short turns so caching holds, and a resumed
  session keeps the framing it opened with. Add to the brief's composition, not to the session's
  tool set — the confinement is the point.
- **The brief's `origin` is load-bearing, not metadata.** `conversation` means the person is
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
