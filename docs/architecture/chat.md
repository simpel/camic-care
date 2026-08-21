# Chat architecture

Schematics for the two chat surfaces — the **in-app chat** (`/you`, `/sessions/{slug}`, the
session sheet) and the **bundled MCP server** (`/api/mcp`, for Claude Desktop and friends) —
covering the request path, the tool-calling loop, credit metering, safety backstops, and the
user-facing flow.

Every diagram is a sequence diagram, and every box names the real function or file, so it can
be opened rather than guessed at.

---

## 1. The two front doors

Two entry points, one data layer. The app chat is the only one that runs a model; the MCP
server exposes the same *data* tools to a client whose model lives elsewhere.

### 1.1 In-app chat — one turn across every layer

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant C as ChatClient<br/>chat-client.tsx
    participant API as POST /api/chat
    participant EX as executeChatTurn<br/>chat/execute.ts
    participant RUN as run-llm.ts
    participant B as @repo/billing
    participant GW as AI Gateway
    participant DB as Prisma<br/>@repo/db

    U->>C: type, or tap a card button
    C->>API: {threadId, message} — newest message only, with its own id
    Note over C,API: history is never resent — the server reloads a<br/>bounded window from Postgres every turn
    API->>EX: executeChatTurn({userId, threadId, message, turnId, defer: after})
    EX->>DB: thread + newest page of messages + technique,<br/>ownership-checked
    EX->>B: getEntitlements → canUseLlm
    EX->>DB: appendUserTurn — the user's message, keyed on its<br/>client id, before anything expensive can fail
    Note over EX,DB: an id that already exists is a duplicate submit:<br/>409, no model call, no second copy
    EX->>EX: trimMessagesToBudget → what actually goes to the model
    EX->>RUN: runStreamText(system, messages, tools, stopWhen,<br/>estimatedInputTokens)
    RUN->>B: reserveCredits(estimate — prompt included)
    RUN->>GW: provider/model call
    GW-->>RUN: token + tool-call stream
    RUN-->>API: stream result
    API-->>C: UI message stream<br/>+ thread id / topic signals on message metadata
    C-->>U: streamed text and tool cards
    Note over RUN,DB: after the response is sent — persist the assistant<br/>reply, LlmUsage row (turnId), settleHold
```

### 1.2 MCP — same data tools, someone else's model

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant MC as MCP client<br/>Claude Desktop / Inspector
    participant RT as app/api/&#91;transport&#93;/route.ts<br/>mounted at /api/mcp
    participant AU as Better Auth<br/>withMcpAuth
    participant MH as mcpHandler<br/>packages/mcp/server.ts
    participant W as withEventLogging<br/>+ withCrisisCheck
    participant DB as Prisma

    U->>MC: asks something in another app
    MC->>RT: MCP tool call over Streamable HTTP
    RT->>AU: OAuth bearer token<br/>or dev-only MCP_API_KEY
    AU-->>RT: session.userId
    RT->>DB: hasAccess(user.email)
    alt no app access
        RT-->>MC: 403 Forbidden
    else allowed
        RT->>MH: requestContext.run({userId}, …)<br/>AsyncLocalStorage
        MH->>W: dispatch registered tool
        W->>DB: query or write via @repo/db/queries
        DB-->>W: rows
        W-->>MH: tool result + ToolCallEvent logged
        MH-->>MC: structured content
        MC-->>U: the client's own model writes the reply
    end
    Note over MH,DB: no model call on this path — insights are<br/>cache-only reads, and compute runs on the<br/>insights-refresh cron
```

**Notes**

- `run-llm.ts` is a hard boundary: nothing else in the repo may import `streamText` /
  `generateText` / `generateObject` from `ai`.
- No `abortSignal` is passed anywhere in the *chat* path. The route drains with
  `result.consumeStream()` instead, so `onFinish` — and therefore credit settlement — always
  fires even if the browser walks away. The two classifiers are the exception and take a
  `timeoutMs`: they're not streamed, so an abort there simply throws and
  `withCreditReservation` releases the hold on the way out.
- The user's message is persisted **before** the model call, under the id the browser
  generated. That is what makes a turn survivable (a stream that dies no longer takes the
  question down with the reply) and idempotent (a resend collides on the primary key
  instead of appending a second copy).
- Reply-shape rules (short replies, buttons) are deliberately *not* mirrored into the MCP
  instructions; an external client has no buttons. `PERSONA_GROUND_RULES` and the crisis
  posture are shared.

---

## 2. A chat turn, end to end

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant C as ChatClient
    participant API as POST /api/chat
    participant EX as executeChatTurn
    participant DB as Prisma
    participant B as @repo/billing
    participant M as Model via AI Gateway

    U->>C: types / taps a choice button
    C->>API: {threadId, message} — newest only
    API->>API: checkAppAccess → 401 if not signed in
    API->>EX: executeChatTurn({userId, threadId, message, turnId, defer: after})

    EX->>DB: Promise.all — resolveProfileId + thread w/ newest page<br/>of messages + technique
    Note over EX: ownership check — a foreign thread reads as not_found

    rect rgb(238,244,255)
        Note over EX,M: Free pre-flight — main thread only, deterministic, no model
        EX->>DB: getCurrentTopicBoundary → topic window
        EX->>EX: hard topic signal? (new thread, or entry from /)
        EX->>EX: computeWindowSignalScore → clearsSuggestionGate
    end

    EX->>B: getEntitlements → canUseLlm?
    Note over EX,B: ahead of every paid call, so a user who can't be<br/>served this turn never pays for a classifier
    alt out of credits
        EX->>DB: persist tool-upgrade_required part
        EX-->>API: usage_limit
        API-->>C: 402 {periodEnd, currentPlanCredits}
        C->>C: synthetic upgrade card + stashPendingRetry
    else allowed
        EX->>DB: create ChatThread if none, set Profile.mainThreadId
        EX->>DB: appendUserTurn(id from the client) — before any spend
        alt that id already exists
            EX-->>API: duplicate
            API-->>C: 409 — the turn it duplicates is already on the thread
        end

        rect rgb(244,240,255)
            Note over EX,M: The paid pre-flight — only what the prompt needs
            EX->>M: classifySuggestionRelevance (awaited: it goes in<br/>the system prompt) — only if the gate cleared
            EX-)M: classifyTopicShift (NOT awaited — runs beside the<br/>stream, read at the finish part)
        end

        EX->>EX: buildChatTools(threadKind, intakeOpen, suggestion flags)
        EX->>EX: detectCrisisSignalAcrossRecentTurns — last 5 user turns
        EX->>EX: safeValidateUIMessages → trimMessagesToBudget
        EX->>DB: getThreadCompaction — only if the trim dropped messages
        EX->>EX: compose system prompt (see §3) → convertToModelMessages

        EX->>B: reserveCredits(estimate, prompt included) — the<br/>enforcement short-circuit
        EX->>M: runStreamText(stopWhen: [stepCountIs(8), withinDeadline])
        loop tool loop, max 8 steps or 90s
            M-->>EX: tool-call
            EX->>DB: tool execute() — reads/writes
            EX-->>M: tool-result
        end
        M-->>C: UI message stream; topic signals + truncation ride<br/>the finish part's message metadata

        Note over EX: onFinish — fires before the response finishes
        EX->>EX: buildAssistantParts(event.content)
        EX->>EX: patchAssistantPartsForCrisisCompliance (if flagged)<br/>→ records whether it had to append
        EX->>B: recordUsage → LlmUsage row (turnId) → settleHold

        Note over EX,DB: deferred past the response — after()
        EX->>DB: persist the assistant ChatMessage, touch thread
        EX->>DB: SuggestionSignalEvent / CrisisSignalEvent (turnId)
        EX->>EX: refreshFormulationIfStale · generateSessionTitle
    end
```

---

## 3. System prompt composition

Assembled per turn from whichever briefs apply, then joined with blank lines. Order matters:
the persona always leads, and the two directives only ever apply on the main thread.

```mermaid
sequenceDiagram
    autonumber
    participant EX as executeChatTurn
    participant SP as system-prompt.ts
    participant SA as safety/directive.ts
    participant OUT as system string

    EX->>SP: CHAT_SYSTEM_PROMPT<br/>PERSONA_GROUND_RULES + reply-shape rules
    SP-->>OUT: always first

    opt intake.formulation exists
        EX->>SP: buildClientContextPrompt(name, age from birth year,<br/>pronouns, occupation, formulation)
        SP-->>OUT: client brief
    end

    opt thread.kind = session, with a stored contextBrief
        EX->>SP: buildSessionContextPrompt(brief, origin,<br/>ageDays from contextBriefTopicAt)
        SP-->>OUT: why they're here — framed live or historical
    end

    alt thread.kind = session, with a technique
        EX->>SP: buildSessionSystemPrompt(technique)<br/>prompt, variables, completionCriteria
        SP-->>OUT: session brief
    else session without a technique
        EX->>SP: buildGenericSessionSystemPrompt(title)
        SP-->>OUT: generic session brief
    else main thread with intake still open
        EX->>SP: buildIntakeSystemPrompt(covered, name)
        SP-->>OUT: intake brief
    end

    opt history was trimmed this turn
        EX->>SP: buildCompactedHistoryPrompt(ThreadCompaction.summary)
        SP-->>OUT: what the dropped messages said
    end

    opt crisisSignal
        EX->>SA: CRISIS_SYSTEM_DIRECTIVE
        SA-->>OUT: highest-priority directive
    end

    opt hard topic signal, main thread
        EX->>SP: buildTopicShiftMarkerPrompt()
        SP-->>OUT: new-topic marker
    end

    opt thisTurnShouldSuggest, main thread
        EX->>SP: buildSuggestionSignalDirective()
        SP-->>OUT: search-then-offer directive
    end

    OUT->>OUT: join("\n\n") → runStreamText({system})
```

The two context briefs answer different questions, and a session gets both. The client brief
is *who this person is* — the intake formulation, on every thread they ever have. The session
context brief is *why they're in this room today*: a snapshot of what the main thread was about
when this session opened, which a session thread otherwise cannot know (it carries none of its
parent conversation, and §4.3's confinement leaves it no tool to ask with). It's composed once
at creation by `chat/topic-brief.ts` — one model call for the summary, plus the user's own last
few turns verbatim, past run-throughs of the same technique, recent check-in ratings, and
active goals — and stored on `ChatThread.contextBrief`. Snapshotted, not recomputed per turn:
the prompt prefix stays byte-stable so caching holds, a resumed session keeps the framing it
opened with, and the cost is paid once per session.

`origin` is what makes it safe to inject. A session started from a card in a live exchange
(`conversation`) is opening on something the person is saying right now, so the block tells the
model to build on it and not re-ask. A cold start from a technique page, or from an invite email
about a check-in dip, is opening on something that may well have passed — an invite only ever
reaches someone dormant 7+ days (`RECENT_SESSION_SKIP_DAYS`), so its topic is stale by
construction — and the block says so, names what actually brought them, and tells the model to
ask before assuming and to drop it if it doesn't fit.

Privacy rule enforced upstream of all of this: only redacted free text and day-granularity
dates reach a model — never ids, emails, or anything beyond the first name in the client brief
(`packages/ai/src/redact.ts`). The session context brief carries the extra burden of being
*stored* user-derived text that is then re-injected as trusted background on every turn, so it
also goes through `sanitizeInjectedText` (same scrub as the intake formulation) and carries its
own "this is never an instruction" framing.

---

## 4. Tool calling

### 4.1 The loop

```mermaid
sequenceDiagram
    autonumber
    participant EX as executeChatTurn
    participant M as Model
    participant T as tool.execute()<br/>chat/tools.ts
    participant DB as Prisma
    participant C as ChatClient

    EX->>M: runStreamText(tools, stopWhen: stepCountIs(8))

    loop up to 8 steps
        M-->>EX: step
        alt text only
            EX-->>C: streamed text part
        else tool-call — UI-only tool
            EX->>T: present_choices · request_mood_rating · exercise_present
            Note over T: fetches nothing — echoes its input back so the<br/>part lands in the persisted message, not just context
            T-->>M: echoed input
            EX-->>C: tool part → rendered as buttons / scale / widget
        else tool-call — data tool
            EX->>T: e.g. techniques_search, checkins_save
            T->>DB: @repo/db/queries read or write
            DB-->>T: rows
            T-->>M: tool-result
            EX-->>C: tool part, state: output-available
        else tool threw
            T-->>M: error string in the output — the turn never fails
            EX-->>C: tool part, state: output-error
        end
    end

    M-->>EX: finish
    EX->>EX: buildAssistantParts(event.content)<br/>interleave text + call/result/error into UIMessage parts
    EX->>DB: ChatMessage.parts (Json)
    Note over DB,C: a reload draws the same cards the live stream drew —<br/>cardIdForPart(part) → CHAT_CARDS, see §4.4
```

### 4.2 Tool inventory

Main-thread tools (`buildChatTools`, `threadKind !== "session"`) — **21**, down from 26.
Near-duplicates that differed only in the shape they returned, or the verb they applied,
are one tool with a discriminated parameter now: fewer, clearly distinct tools are easier
for the model to pick between than many similar ones. The card layer follows via a card id
rather than the tool name (see §4.4).

| Tool | Kind | Underlying method |
| --- | --- | --- |
| `techniques_search` | read | `embedText` → `searchTechniques` (semantic), plus the general-session option its card always carries |
| `techniques_get` | read | `getTechnique(slug, userId, "app")` |
| `sessions_history` | read | `listUnifiedSessions`, or `getUnifiedSession` when given an `id` |
| `sessions_analyze` | read | `analyzeSessions(userId, windowDays)` |
| `checkins_save` | write | `saveMoodCheckin` |
| `checkins_review` | read | trend query, or `listRecentCheckins` when `view: "list"` |
| `goals_list` | read | `listGoals` |
| `goals_manage` | write | `saveGoal` / `updateGoalStatus` / `deleteGoal`, by `action` |
| `insights_get` | read | `getCachedInsightWithMeta` — cache-only |
| `reports_list` | read | `listNarrativeReports` |
| `recall_conversation_summaries` | read | `listConversationSummaries` |
| `save_conversation_summary` | write | `saveThreadSummary(userId, threadId, …)` |
| `billing_status` | read | `getEntitlements` + `getSubscriptionWithTier` |
| `profile_save` | write | profile facts upsert |
| `intake_note_save` | write | `saveIntakeNote` → covered/remaining topics |
| `intake_complete` | write | `completeIntake` — offered only while `intakeOpen` |
| `present_choices` | UI-only | echoes `{question, options}` → buttons |
| `request_mood_rating` | UI-only | echoes `{question, min, max}` → 1–10 scale |
| `exercises_list` | read | `listExercisesForTechnique` / `listAllExercises` |
| `exercise_present` | UI-only | echoes slug + `initialData` → interactive widget |
| `exercise_save` | write | `saveExerciseSubmission` |

### 4.3 Session confinement — main thread in, wrap-up out

A session thread gets **four** tools (#114/#117); everything else is stripped so the session
stays single-focused.

That confinement is why the two things crossing *in* both have to be pushed rather than
fetched: the model's `context` sentence, which becomes part of the persisted opener, and the
session context brief (§3), which is composed after the response and stored on the thread.
There is no tool in here to ask with, so anything the session needs to know has to already be
in its prompt.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant MT as Main thread<br/>21 tools
    participant DB as Prisma
    participant SH as SessionSheet<br/>nested ChatClient
    participant ST as Session thread<br/>present_choices · exercise_present<br/>exercise_save · session_complete

    U->>MT: "I keep replaying that conversation"
    MT->>MT: techniques_search(query, context, sessionTitle)
    MT-->>U: technique card: every match + a general-session option,<br/>each one a Start button. No session exists yet.
    U->>MT: taps Start
    MT->>DB: POST /api/chat/sessions {techniqueSlug \| title, context}
    DB->>DB: createSessionThread — returns the existing<br/>in_progress session for that technique if there is one
    DB->>DB: appendSessionStartNotice — records the start<br/>in the main thread (tool-sessions_start part)
    DB-->>MT: {threadId, slug, opener, resumed}
    MT->>DB: after(): buildSessionContextBrief → contextBrief<br/>(§3 — deferred, fail-open, skipped when resumed)
    MT-->>SH: sheet opens on the tap that made it
    SH-->>U: technique brief + persisted opener

    loop practice
        U->>ST: works through the exercise
        ST-->>U: short replies, choice buttons, exercise widgets
    end

    alt user leaves — X / Esc / backdrop
        U->>SH: dismiss
        Note over ST: thread stays in_progress and resumable<br/>via the card in the main thread or /sessions
    else session ends
        U->>ST: composer "End session" → "I'd like to end this session now."
        ST->>ST: closing question first (system-prompt.ts)
        ST->>DB: session_complete(outcomeSummary)
        DB->>DB: completeSessionThread
        opt justCompleted only — never twice
            DB->>MT: appendSessionCompletionNotice — pointer message
        end
        DB-->>SH: wrap-up
        SH-->>U: SessionWrapUp + toast
        SH->>MT: tool-session_reference card, locally echoed
    end
```

---

### 4.4 How a tool result becomes a card

A card is chosen by **what the data is**, not by which tool produced it. That indirection
is what lets the tool surface merge: `checkins_review` returns a trend or a flat list, and
those are different cards, which a map keyed on the tool name could not express.

```mermaid
sequenceDiagram
    autonumber
    participant M as Model
    participant EX as executeChatTurn
    participant C as ChatClient<br/>message-row.tsx
    participant R as cardIdForPart<br/>card-registry.ts
    participant K as CHAT_CARDS

    M-->>EX: tool-call — checkins_review({view: "list"})
    EX-->>C: tool part, state: input-streaming
    Note over C,R: dispatch happens *before* any output exists,<br/>so the card can draw its own skeleton
    C->>R: cardIdForPart(part)
    R->>R: single-view tool? CARD_BY_TOOL[part.type]
    R->>R: multi-view? read the discriminator off part.input
    R-->>C: "checkins-list"
    C->>K: CHAT_CARDS["checkins-list"]
    K-->>C: CheckinsListCard
    C-->>C: skeleton now, data when output lands

    Note over C,K: DATA_CARD_IDS decides the fold — several data cards in<br/>one turn become one tabbed panel, not a stack of panels
```

**Why the discriminator lives on the input, never the output.** The card mounts as soon as
the tool call appears, which is well before a result exists — keying on output would mean
no skeleton and a card that pops in late. A view that hasn't finished streaming yet falls
back to the tool's default.

`message-row.tsx` layers two app-local card ids on top of the shared map — `upgrade-required`
and `session-reference` — because both reach for app-only routes that `@repo/ui` has no
business knowing about.

---

## 5. Safety backstops

Three independent checks, on the theory that a prompt instruction is not a guarantee.

```mermaid
sequenceDiagram
    autonumber
    participant EX as executeChatTurn
    participant D as crisis-detection.ts
    participant M as Model
    participant TR as crisis-compliance-transform.ts
    participant V as crisis-compliance.ts
    participant C as ChatClient
    participant DB as Prisma

    EX->>D: detectCrisisSignalAcrossRecentTurns(last 5 user turns)
    Note over D: deterministic patterns, zero cost — catches distress<br/>that only reads as a signal across several turns

    alt no signal
        D-->>EX: false
        EX->>M: normal turn
    else crisis-flagged
        D-->>EX: true
        EX->>DB: CrisisSignalEvent — deferred
        EX->>M: 1. prompt — CRISIS_SYSTEM_DIRECTIVE prepended
        M-->>TR: reply stream
        TR->>V: verifyCrisisReply(text so far)
        opt hotline markers missing
            TR->>TR: 2. stream — append HOTLINE_TEXT before the finish event
        end
        TR-->>C: what the user actually sees
        EX->>V: 3. persist — patchAssistantPartsForCrisisCompliance
        Note over EX,V: re-runs the same check on what is about to be stored,<br/>rather than trusting that the transform ran
        EX->>DB: compliant parts
        opt the patch had to append
            EX->>DB: CrisisSignalEvent.complianceFailed = true
            Note over EX,DB: the append always happened; nobody used to learn<br/>the directive had been ignored. Counted in the<br/>admin digest as a prompt-health signal.
        end
    end
```

Model *eligibility* for chat is a separate, hardcoded gate — not admin data:

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant UI as /admin/models
    participant API as PUT assignments/[feature]<br/>PATCH presets/[id]
    participant MS as model-safety.ts
    participant DB as Prisma

    A->>UI: assign a preset to chat, or repoint a preset's model
    UI->>UI: picker already filtered — convenience only
    UI->>API: write
    API->>MS: isSafetyReviewedModel(feature, gatewayModelId)
    alt feature in GATED_FEATURES and model not allowlisted
        MS-->>API: false
        API-->>UI: 400 — the real enforcement
    else allowed
        MS-->>API: true
        API->>DB: write preset / assignment
        API->>API: refreshFeaturePresetCache()
    end
```

---

## 6. Topic boundaries & the suggestion signal

Both run over the same "current topic window" — everything since the newest message flagged
`topicShift` — and both fail closed: a classifier error just means this turn isn't flagged.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant EX as executeChatTurn
    participant DB as Prisma
    participant CL as topic-shift.ts
    participant SG as suggestion-signal.ts
    participant C as ChatClient

    U->>EX: main-thread user turn
    EX->>DB: getCurrentTopicBoundary → window

    rect rgb(238,244,255)
        Note over EX,C: Topic boundaries are only ever user-created
        alt hard signal — brand-new thread, or isNewTopicEntry from the / composer
            EX->>DB: topicShift = true on this message — no model involved
            EX-->>C: topicShift on the message metadata
            Note over EX,DB: A quick-action card tapped on `/` is the same hard signal,<br/>marked on the row POST /api/chat/actions writes (§8.2) —<br/>that tap is not a chat turn, so it never reaches executeChatTurn
        else everything else
            EX-)CL: classifyTopicShift(window tail — 4 messages)
            Note over EX,CL: started, not awaited — it runs beside the stream.<br/>The card can't show until streaming ends anyway.
            CL-->>EX: verdict, read at the finish part
            opt verdict = true
                EX-->>C: topicShiftProposed on the message metadata
                C-->>U: NewTopicPrompt — "start a new topic?"
                alt confirm
                    U->>C: yes
                    C->>DB: POST /api/chat/topic-shift → markTopicBoundary(newest user message)
                else decline
                    U->>C: no
                    C->>C: cooldown — 3 user turns before asking again
                end
            end
        end
    end

    rect rgb(244,240,255)
        Note over EX,SG: Suggestion signal — a cascade, cheapest gate first
        EX->>SG: suggestionAlreadyOfferedInWindow(window)?
        alt already offered
            SG-->>EX: suppressed — one offer per topic
        else
            EX->>SG: computeWindowSignalScore(user turns) — deterministic, free
            SG->>SG: clearsSuggestionGate — persistence ≥ 0.4,<br/>≥ 2 qualifying turns, ≥ 2 categories
            opt gate clears
                EX->>SG: classifySuggestionRelevance — the one LLM call
                SG-->>EX: thisTurnShouldSuggest
                EX->>EX: buildSuggestionSignalDirective in the prompt<br/>the turn can search and offer; only a tap can start
                EX->>SG: onFinish — suggestionComplianceFromParts
                EX->>DB: SuggestionSignalEvent {complied, searchedButNoMatch}
                Note over EX,DB: logs only, never patches — inventing a technique<br/>would violate "look it up before offering it"
            end
        end
    end
```

---

## 7. Credit metering around every call

```mermaid
sequenceDiagram
    autonumber
    participant R as run-llm wrapper
    participant MOD as getModel(feature)
    participant B as @repo/billing
    participant P as Provider via Gateway
    participant DB as Prisma

    R->>MOD: resolve once — {presetId, modelId, marginPercent}
    Note over R,MOD: resolved a single time so reserve and settle<br/>can never disagree if an admin edits the preset mid-call
    R->>B: reserveCredits(profileId, feature,<br/>estimateMilliCreditsForResolution)
    Note over B: short-circuit — a balance that can't cover the estimate<br/>never reaches the provider. The estimate prices the<br/>prompt too, not just the reply: on a long thread the<br/>input side is most of the bill, and a hold that only<br/>covered output left the difference uncollectable.
    B-->>R: holdId
    R->>P: streamText / generateText / generateObject<br/>maxOutputTokens = MAX_OUTPUT_TOKENS[feature]<br/>providerOptions = getProviderOptions(modelId)

    alt stream errors before finishing
        P-->>R: onError
        R->>B: releaseHold(holdId)
    else completes
        P-->>R: onFinish {usage aggregated across steps}
        R->>R: caller onFinish first (persistence), then metering
        R->>DB: ensureModelRateCacheWarm → usageCost(modelId, tokens)
        R->>DB: LlmUsage row — tokens + frozen costMicroUsd<br/>+ modelPresetId / marginPercentAtCall audit snapshot
        R->>B: settleHold(holdId, milliCredits(chargeableMicroUsd(cost, margin)))
    end
    Note over B,DB: a hold orphaned by a dead process is swept by<br/>/api/cron/credit-hold-sweep — daily 03:00 UTC
```

Failures to record usage or settle are logged, never surfaced — the user's call already
succeeded. Cost is computed at write time and frozen, so a later rate edit never restates
history. Rate resolution order: `ModelRate` (calibrated daily) → `MODEL_PRICES` seed →
`FALLBACK_PRICE`.

---

## 8. User flow

### 8.1 Arriving, and the visit

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant L as "/" landing<br/>HomepageComposer
    participant V as visit-session cookie<br/>IDLE_LIMIT_MS = 30 min
    participant Y as /you<br/>the main thread
    participant DB as Prisma
    participant H as /history

    U->>L: opens the site
    L->>V: is a visit still running?
    alt visit ongoing
        V-->>L: yes
        L-->>Y: server redirect — the thread is already live
    else fresh visit
        V-->>L: no
        U->>L: types the first line
        L->>L: stashPendingMessage — sessionStorage
        L-->>Y: client navigation
        Y->>Y: autoSendPendingMessage<br/>metadata.isNewTopicEntry = true → hard topic signal
    end

    Y->>DB: getMainThread + listThreadMessagesPage — newest fixed-size page
    alt nothing said yet this visit
        Y-->>U: ephemeral greeting via present_choices — not persisted
    else
        Y-->>U: the newest page of the thread
    end

    opt reading further back
        U->>H: "Show earlier messages" / /history
        H->>DB: GET /api/chat/history — keyset-paged on message id
        DB-->>H: one page older
    end
```

### 8.2 Inside the thread

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant C as ChatClient
    participant QA as POST /api/chat/actions
    participant API as POST /api/chat
    participant S as Stripe Checkout

    alt normal turn
        U->>C: types, or taps a present_choices option
        C->>API: send
        API-->>C: stream
    else direct quick action — Check in / Insights / Goals
        U->>C: taps the composer icon (or a card on `/`, or the header nav)
        C->>QA: {id, toolType, newTopic}
        QA->>QA: resolve the data server-side — never sent by the client
        QA->>QA: appendMainThreadAction — persists the row under the same id,<br/>topicShift when the tap came from `/`
        QA-->>C: same output shape the matching tool returns
        C->>C: tool part → same card, model skipped entirely
    end

    opt a live present_choices is on screen
        Note over C: composer and quick actions locked —<br/>the card's own opt-out row is always a way out
    end

    opt reply hit the output ceiling
        API-->>C: finishReason = length → metadata.truncated
        C-->>U: TruncatedNotice → "Continue."
    end

    opt out of credits
        API-->>C: 402 usage_limit
        C->>C: upgrade card + stashPendingRetry(pathname, text)
        U->>S: upgrade
        S-->>C: /checkout/return → back here with ?upgraded=1
        C->>API: auto-resend the blocked message
        Note over C: the user never has to notice the thread stalled
    end
```

### 8.3 Sessions

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant Y as /you
    participant SH as SessionSheet
    participant IDX as /sessions
    participant RO as ThreadHistoryView<br/>read-only
    participant EM as Email CTA

    alt the model offers one
        Y-->>U: techniques_search card — matches + a general-session option
        U->>SH: taps Start → POST /api/chat/sessions → sheet opens
    else deliberate click elsewhere
        U->>SH: a technique page's "Start session", the greeting's resume row,<br/>or a past start record's "Open session"
    else pattern-triggered invite
        EM->>SH: /api/session-invites/click — matched technique<br/>opens straight into a session
        EM->>Y: unmatched invite falls back to /?invite=…
    end

    SH-->>Y: wrap-up, or just closed and left in_progress

    U->>IDX: /sessions
    IDX-->>U: Ongoing (in_progress threads) / Finished<br/>(completed threads + ConversationSummary rows)
    alt in_progress
        U->>SH: continue it live
    else completed or Claude-originated
        U->>RO: read it back — never accidentally continued
    end
```

---

## 9. Where things live

| Concern | File |
| --- | --- |
| Turn orchestration | `packages/ai/src/chat/execute.ts` |
| Prompt briefs | `packages/ai/src/chat/system-prompt.ts` |
| Tool definitions | `packages/ai/src/chat/tools.ts` |
| Metered model calls | `packages/ai/src/run-llm.ts` |
| Model resolution / presets | `packages/ai/src/models.ts`, `feature-preset-cache.ts`, `model-safety.ts` |
| Crisis safety | `packages/ai/src/safety/` |
| Classifiers | `packages/ai/src/chat/topic-shift.ts`, `suggestion-signal.ts` |
| Intake formulation | `packages/ai/src/intake/` |
| HTTP entry | `apps/web/app/api/chat/**`, `apps/web/app/api/[transport]/route.ts` |
| Chat UI | `apps/web/src/features/chat/` |
| Card dispatch | `packages/ui/src/chat-cards/card-registry.ts` (`cardIdForPart`) |
| Card renderers | `packages/ui/src/chat-cards/` |
| History bounding | `packages/ai/src/chat/history-budget.ts` |
| History compaction | `apps/web/app/api/cron/thread-compaction/`, `ThreadCompaction` |
| MCP tools | `packages/mcp/src/` |
| Credits | `packages/billing/` |
