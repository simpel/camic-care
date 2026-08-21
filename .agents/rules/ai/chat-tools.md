---
trigger: glob
glob: packages/ai/src/chat/**
description: "@repo/ai chat conventions — the short-replies-plus-buttons contract, where a rule belongs (system prompt vs tool description), when to merge near-duplicate tools, and chat's output-token ceiling. Also loaded via packages/ai/AGENTS.md's import for Claude Code."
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
- **An offer is recorded by the tool, resolved by the route, and never by the
  model.** `techniques_search`'s `execute` writes the `TechniqueOffer` row and
  its candidates (it's the only place that has the ranked results and their
  winning cue ids), returns `offerId` on the tool output, and the card posts that
  back with whichever option is tapped; `POST /api/chat/sessions` is what marks
  the outcome. Writing the offer from `onFinish` instead would lose every offer
  belonging to a turn that failed after the tool ran, which biases conversion
  rates in the flattering direction. Both writes are best-effort — a missing
  analytics row must never cost someone their reply or their session.
- **`proactive` is the turn's fact about itself, not a tool argument.** Whether a
  search came from the suggestion gate or from someone asking decides whether
  `Technique.proactiveTier` restricts the results, and that is the mechanism
  letting the gate threshold sit low without offering trauma-processing work to
  someone who typed one anxious sentence. It's passed into `buildChatTools` from
  `thisTurnShouldSuggest` precisely so the model can't assert it. The one thing
  the model *can* set is `includeAllTiers`, described narrowly for when someone
  names that kind of work themselves — and its use is recorded on the offer so
  over-use is auditable rather than invisible.
- The suggestion gate's thresholds live in the `SuggestionPolicy` row, not in
  module constants. When a change belongs in the threshold rather than in prompt
  wording, it's a policy edit at `/admin/suggestions`, not a redeploy.
- **The gate decides by proximity to the cue index, never by a list of words.**
  `probeTurnProximity` embeds the turn and scores it against the same
  `technique_cue` vectors that answer the search, gated on
  `SuggestionPolicy.minProximity`. It used to be five affect categories of
  hand-written regexes, and that is the single worst bug this feature has had: a
  production thread spent ten turns on frustration and rumination, matched none
  of them, and no proactive offer was ever made in 41 evaluated turns. If you
  find yourself adding a phrase to a list so the gate notices something, the list
  is the bug — write a `TechniqueCue` instead, which improves the gate and the
  ranking in one move.
  - Two consequences worth not undoing. The probe applies the **same tier floor
    and cue gating** as the search that follows (`bestCueProximity` shares
    `allowedTiers`/`cueGate` with `searchTechniques`), so the gate cannot clear on
    a cue the search would then filter out. And a probe failure returns **null,
    not zero** — zero would read as "maximally irrelevant" on every turn during a
    Gateway outage, which is the same silent-nothing failure as the word list.
  - The bar is calibrated by `evals/src/retrieval`'s gate sweep, not by eye. That
    suite needs no model turn and no credits, which is the reason the gate is
    measurable at all now — a boolean regex could only ever be exercised through
    the metered chat suite, so it never was.
