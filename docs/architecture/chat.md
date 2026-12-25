# Chat architecture

There are two kinds of conversation in the app, and one outside it:

- **The main chat** (`/you`) reports on how someone is doing, talks about it, and suggests
  sessions. It never runs one. Its replies are generated components (OpenUI Lang).
- **A practice session** (`/sessions/{id}`, or a panel over the main chat) works through one
  technique. Plain chat with a few cards. Only a person's tap starts one.
- **The MCP server** (`/api/mcp`) gives the same data to a client with its own model.

---

## 1. The front doors

### 1.1 One turn in the app

The main chat and a session share one route and one function. They differ in the plan.

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant C as useConversation
    participant API as POST /api/chat
    participant EX as executeChatTurn
    participant PL as planMainTurn /<br/>planSessionTurn
    participant RUN as run-llm.ts
    participant DB as Prisma

    U->>C: types, or taps an answer
    C->>API: {threadId, message, answersOpening?, retry?}
    Note over C,API: only the newest message; the server loads the rest
    API->>EX: executeChatTurn
    EX->>DB: thread + newest messages + practice session, ownership-checked
    alt session already finished
        EX-->>API: session_closed
    else out of credits
        EX->>DB: store the upgrade card
        EX-->>API: usage_limit → 402
    else allowed
        opt answersOpening
            EX->>DB: recordOpening — our stored copy, never the browser's
        end
        EX->>DB: appendUserTurn, keyed on the browser's id
        Note over EX,DB: the id already exists → 409. "Try again" sends retry,<br/>which answers a stored message that never got a reply
        EX->>PL: prompt, tools, stop conditions, offer card
        EX->>EX: buildModelHistory — token budget, compaction recap
        EX->>RUN: runStreamText
        RUN-->>API: stream
        API-->>C: UI message stream, plus the offer card if there is one
        Note over EX,DB: after the response: store the reply, usage, crisis event
    end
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

- `run-llm.ts` is a hard boundary: nothing else may import `streamText`, `generateText` or
  `generateObject` from `ai`.
- The route drains the stream itself (`consumeStream`), so credits settle even if the browser
  leaves.
- The user's message is stored **before** the model call. A stream that dies never takes the
  question with it, and a double tap can't be answered twice.
- Reply shape is app-specific and not mirrored into the MCP instructions. `PERSONA_GROUND_RULES`
  and the crisis posture are shared.

---

## 2. The main chat's replies

The whole reply is a program in OpenUI Lang:

```
root = Reply([t, chart, c])
t = Text("Your last two weeks have been climbing, with a dip on Sundays.")
chart = MoodTrend(14)
c = Choices(["Sundays are when I dread work", "Something else is on my mind"])
```

```mermaid
sequenceDiagram
    autonumber
    participant M as Model
    participant C as MainMessage
    participant L as replyLibrary<br/>reply-library.tsx
    participant B as GET /api/chat/blocks
    participant DB as Prisma

    M-->>C: program text, streaming
    C->>L: draw what has arrived so far
    L->>B: MoodTrend(14) → load the values
    B->>DB: loadBlock, for the signed-in person
    B-->>L: data → chart
```

- **One definition, two readers.** `packages/ai/src/chat/openui/components.ts` lists each
  component with its description and props. The server builds the prompt from it; the browser
  attaches a renderer to each entry (`REPLY_RENDERERS`). Adding a component means adding it in
  both, plus a loader in `blocks.ts` if it shows data. A test fails if one is missing.
- **The model never writes a number about someone.** It names what to show; `blocks.ts` loads it.
- **`replyToPlainText`** turns a stored reply into words, for history sent to a model, summaries
  and the crisis check. Never read a stored program as prose.
- Text that isn't a valid program is drawn as text, so older messages and a stray reply both work.

| Component | Shows |
| --- | --- |
| `Text` | what it says |
| `Choices` | 2-4 answers to tap |
| `MoodCheckin` | the 1-10 scale; the tap saves |
| `MoodTrend`, `RecentCheckins` | check-ins |
| `Insight` | overview, themes, effectiveness or patterns |
| `Goals`, `PastSessions`, `Reports`, `Plan` | what the names say |
| `SessionSuggestion` | one technique with a start button |

---

## 3. The opening

What the main chat says first (`getOpening`, `packages/ai/src/chat/opening.ts`): how they've
been, one thing worth raising, an open question, and a few ways to answer. It starts a
conversation, so **it never suggests a technique or a session**: there is no component for it in
the program it writes, and the prompt forbids it.

- The model gets a few statements the code has already checked against the numbers, never raw
  ratings or dates. Given both ratings and sessions by date, it invents that one caused the other.
- Written once a day, and again after a new check-in or finished session (`HomeOpening`).
- A new account gets the intake opening. A mood dip gets its own fixed words. Neither costs credits.
- Out of credits or with the model down, it is a template over the same numbers.
- It enters the thread only when it is answered (`answersOpening`).
- A visit ends after 30 quiet minutes (`visit.ts`). Within one, `/you` picks up the conversation
  instead. Older messages load above it.

---

## 4. Suggesting a session

| Way | Who decides | What draws it |
| --- | --- | --- |
| They ask for something to try | the model, via `techniques_search` | `SessionSuggestion` |
| Unprompted, mid-conversation | the decision layer ([jitai.md](./jitai.md)) | the server writes a `data-offer` card |
| Email about a pattern | the session-invites cron | link to the technique's page, with the reason |
| A technique's own page | nobody; it lists what fits and what they've done | "Start session" |

The model is never told to make an unprompted suggestion. The daily cap, the randomization and
the crisis veto are the decision layer's.

---

## 5. Practice sessions

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant P as Technique page,<br/>suggestion or offer
    participant S as POST /api/sessions
    participant DB as Prisma
    participant V as SessionClient<br/>page or panel
    participant EX as executeChatTurn

    U->>P: taps "Start session"
    P->>S: {techniqueSlug, origin, offerId?, inviteId?}
    S->>DB: startPracticeSession
    Note over S,DB: an unfinished session for the same technique is continued.<br/>A new one stores its first line and the 0-10 scale
    S-->>V: {id}
    S->>DB: after(): buildSessionContextBrief → contextBrief
    U->>V: taps a rating — saved by the tap
    loop one step per reply
        V->>EX: their answer
        EX-->>V: short text, answers to tap, or an exercise
    end
    alt the technique is worked through
        EX->>DB: distress_rating, then session_complete
    else they press "End session"
        V->>DB: POST /api/sessions/{id}/end, with an optional closing rating
        DB->>DB: after(): generateSessionWrapUp
    end
    DB-->>V: wrap-up; a note is left in the main chat
```

- **`PracticeSession` is the record**: technique, origin, status, before and after, summary. Its
  `ChatThread` holds only the messages.
- **No data access**, and only these tools (`session-tools.ts`): `present_choices`, `distress_rating`,
  `exercise_present` (only if the technique has exercises), `session_complete`. The first three
  end the turn.
- **Saving never depends on the model.** Ratings and finished exercises are saved by the tap.
- **What it knows** is pushed in: the technique's script, the client brief, and `contextBrief`,
  a snapshot of what led here. `origin` tells the model whether that is live or old.
- The page and the panel are the same session. Closing the panel leaves it open to continue.
- A finished session is read-only.

---

## 6. Safety backstops

Three independent checks, on the theory that a prompt instruction is not a guarantee.

```mermaid
sequenceDiagram
    autonumber
    participant EX as executeChatTurn
    participant D as crisis-detection.ts
    participant M as Model
    participant TR as crisis-compliance-transform.ts
    participant V as crisis-compliance.ts
    participant C as Browser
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
        EX->>V: 3. persist — ensureCrisisResources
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

## 7. Topics

A topic is everything since the newest message flagged `topicShift`. Answering an opening, or a
first message ever, starts one. Otherwise `classifyTopicShift` runs beside the stream, and a
positive verdict asks the person (`NewTopicPrompt`); only their yes marks the boundary. Declining
keeps it quiet for a few turns. A classifier error means nothing is asked.

---

## 8. Credit metering around every call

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

## 9. Pages

| Route | What |
| --- | --- |
| `/` | public front page; signed in → `/you` |
| `/you` | the main chat |
| `/techniques` | every technique, with theirs first |
| `/techniques/{slug}` | start or continue, past sessions, what changed, related techniques |
| `/sessions/{id}` | one session, live or finished; old `/sessions/{slug}` links redirect |
| `/library/techniques/{slug}` | the public page for search engines |

---

## 10. Where things live

| Concern | File |
| --- | --- |
| Turn orchestration | `packages/ai/src/chat/execute.ts`, `chat/turn/` |
| Main chat prompt and tools | `packages/ai/src/chat/system-prompt.ts`, `tools.ts` |
| Reply components | `packages/ai/src/chat/openui/`, `blocks.ts` |
| Reply renderers | `apps/web/src/features/chat/reply-library.tsx` |
| Opening | `packages/ai/src/chat/opening.ts` |
| Session prompt, tools, wrap-up | `packages/ai/src/chat/session-prompt.ts`, `session-tools.ts`, `session-wrap-up.ts` |
| Session context brief | `packages/ai/src/chat/topic-brief.ts` |
| Decision layer | `packages/ai/src/jitai/` |
| Metered model calls | `packages/ai/src/run-llm.ts` |
| Model resolution / presets | `packages/ai/src/models.ts`, `feature-preset-cache.ts`, `model-safety.ts` |
| Crisis safety | `packages/ai/src/safety/` |
| Intake formulation | `packages/ai/src/intake/` |
| HTTP entry | `apps/web/app/api/chat/**`, `apps/web/app/api/sessions/**` |
| Chat and session UI | `apps/web/src/features/chat/`, `src/features/sessions/` |
| Cards | `packages/ui/src/chat-cards/` |
| Session queries | `packages/db/src/queries/practice-sessions.ts` |
| History bounding and compaction | `packages/ai/src/chat/history-budget.ts`, `apps/web/app/api/cron/thread-compaction/` |
| MCP tools | `packages/mcp/src/` |
| Credits | `packages/billing/` |
