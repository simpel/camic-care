# Chat-only UI redo: spec

Status: **design complete, ready for implementation**. Produced by working the wayfinder map at [github.com/simpel/camic-health#94](https://github.com/simpel/camic-health/issues/94) — every ticket linked below has the full discussion; this document is the synthesized result, not a replacement for it. This is a **spec**, not the migration itself — implementation is a follow-up execution effort.

## What's changing

The product becomes a **chat-only experience**. Chat is the only primary surface: the logged-out/logged-in startpage and today's `/you` dashboard collapse into one persistent main thread. Everything that thread can do — check-in trends, reports, insights, goals, starting a technique session, upgrading — happens through tool calls rendered as rich inline cards, not through separate dashboard pages. `/you/*` pages survive only as drastically simplified, deep-link-only detail views.

([full discussion](https://github.com/simpel/camic-health/issues/95))

## Scope

**In scope:** onboarding, `/pricing`, billing — all part of this spec ([#97](https://github.com/simpel/camic-health/issues/97)).

**Out of scope:**

- `/learn/*` educational content pages — untouched.
- `/admin/*` admin panel — untouched, internal tool.
- `/waitlist`, `/invite`, `/claim` — untouched pre-signup gating infra (the invite/waitlist gate is site-wide `proxy.ts` middleware, not a page concern — by the time any visitor reaches a page they've already cleared it or have a session; nothing here designs around invite rejection mid-flow).
- On-demand report generation (triggering a report outside the cron cadence) — the reports card stays read-only over existing `NarrativeReport` rows.
- The free-tier "enough to test the app" boundary — superseded by the parallel [Credits-based subscription billing: migration plan](https://github.com/simpel/camic-health/issues/81) / [Remove gated-feature tiering](https://github.com/simpel/camic-health/issues/109) effort. All users are subscribed and burn credits; nothing in this spec adds per-tool paid flags or usage gating — that lives entirely in the billing migration.

([#96](https://github.com/simpel/camic-health/issues/96))

## Thread & data model

([full discussion](https://github.com/simpel/camic-health/issues/114))

`ChatThread` stays one model, gaining:

- `kind` — `main` | `session` (extensible)
- `parentId` — self-relation, cascade delete
- `techniqueId` — restrict delete
- `status` — `in_progress` | `completed`, session-only, no separate "abandoned" state
- `outcomeSummary` — new field, session wrap-up text ([#117](https://github.com/simpel/camic-health/issues/117)), deliberately not reusing `ConversationSummary`

`Profile` gains a unique `mainThreadId` FK, set lazily on first message — this is what enforces exactly one main thread per profile.

**Model:** each user has one persistent main `ChatThread` (home base). Starting a technique session spawns a separate, technique-scoped **child** thread linked to the main one via `parentId`. Finishing a session summarizes and returns to the main thread. This replaces today's flat every-thread-is-a-peer model. ([#100](https://github.com/simpel/camic-health/issues/100))

## Main thread behavior

- **Session entry is chat-only** — the assistant proposes a technique via tool call, or the user asks explicitly in chat. No standalone "start session" button on any deep-link page. ([#99](https://github.com/simpel/camic-health/issues/99))
- **Sessions are resumable** — an abandoned/incomplete session is saved `in_progress`, not discarded, and can be picked back up later. ([#101](https://github.com/simpel/camic-health/issues/101))
- **Return landing** — opening the main thread always shows a fresh, non-persisted, ephemeral greeting (never written to the thread). A small "show history" button above it loads real scrollback inline, above the greeting, then behaves as infinite scroll. An in-progress session is proactively offered as a resume option in this same greeting. ([#102](https://github.com/simpel/camic-health/issues/102), [#117](https://github.com/simpel/camic-health/issues/117))
- **Everything renders as rich inline cards** — mood trend, check-ins, reports, insights, goals each get their own inline chat-rendered card via tool calls; deep-link pages are a fallback/bookmarkable view, never the primary rendering path. ([#103](https://github.com/simpel/camic-health/issues/103))

## Tool-call → inline-card contract

([full discussion](https://github.com/simpel/camic-health/issues/116))

Direct render off each data tool's own output — dispatch by tool name, one component per tool, no paired UI-only render tools (unlike today's `present_choices`/`request_mood_rating` pattern). New read-only tools:

- `checkins_trend`
- `checkins_list`
- `reports_list` — existing `NarrativeReport` rows only, no on-demand generation
- `insights_get(kind)`

Goals reuse the existing `goals_list` as-is. **No per-tool paid gating** — superseded by the credits-based billing migration; usage/credit enforcement lives entirely outside this tool set.

### Card visual design

([full discussion](https://github.com/simpel/camic-health/issues/122), prototype on branch `prototype/inline-card-variants`)

Dispatch by **call count**, not one fixed style:

- **Single data-tool call in a turn** (e.g. "what's my trend?" → one `checkins_trend` call) renders as a **standalone narrative panel** — headline sentence, chart/content, explicit "view full" CTA to the relevant deep-link page. This is the common case.
- **Multiple data-tool calls folded into one turn** (a "how am I doing overall" ask pulling several of the tools above) renders as **one tabbed mini-dashboard card** grouping that turn's results, instead of stacking N separate panels.

No new tool needed for the multi-card case — the model can already call multiple tools in one turn (mirrors the existing `ToolStatusLine`, which already folds consecutive tool calls into one status line); this is purely a rendering-dispatch rule layered on the per-tool component contract above.

## Session mode

- **UI:** a fully distinct screen — technique name, progress/end-state indicator, distinct accent, explicit "End session" control. From the main thread it opens as a 90%-width shadcn `Sheet`; it also has its own standalone, directly revisitable URL/route. ([#105](https://github.com/simpel/camic-health/issues/105))
- **End-state mechanics:** a `session_complete` chat tool lets the model close a session — both model- and user-triggered (via the existing End session control) set `status: completed`, no separate abandoned state. Goal judgment is model-in-context by default, plus a new optional `Technique.completionCriteria` field for authors who want precision. Outcome lands in `ChatThread.outcomeSummary`, rendered as a wrap-up card before returning to the main thread — same treatment regardless of trigger. ([#117](https://github.com/simpel/camic-health/issues/117))
- **Session-invite emails** skip the main-thread detour entirely — the link opens straight into a new session (its own route) for the pattern-suggested technique, with the invite's stored opener as the first message. ([#108](https://github.com/simpel/camic-health/issues/108))

## Nav chrome

A minimal top bar — wordmark + account menu (settings, billing, sign out) — persists outside the chat stream. Everything else is chat-triggered, not nav-linked. ([#104](https://github.com/simpel/camic-health/issues/104))

## Onboarding & logged-out entry

- **Onboarding stays a distinct non-chat wizard flow**, simplified from today's `/onboarding`. Only after it completes does the user land in the main thread with their original pre-login message replayed and acted on. ([#107](https://github.com/simpel/camic-health/issues/107))
- **Content:** trimmed from today's 2 steps to 1 — name only. `reportCadence`/`checkinCadence` default to today's own values (`"weekly"`/`"off"`) at completion time instead of being asked, editable later from `/you/settings`. Handoff mechanics to `/you` unchanged. ([#120](https://github.com/simpel/camic-health/issues/120))
- **Logged-out homepage** becomes composer-only — marketing content removed (already lives at `/pricing` and `/techniques`) — with a template greeting message framing the product before the composer. Hitting send with no session opens an inline modal (reusing `sign-in-form.tsx`) rather than navigating to `/sign-in`. The typed message is stashed in `sessionStorage` before the auth call (survives the magic-link/OAuth round-trip and onboarding), consumed once at `/you`'s mount. ([#118](https://github.com/simpel/camic-health/issues/118))

## Pricing & billing surfaces

- `/pricing` stays a standalone reference page. An in-chat "upgrade" tool call renders the actual pricing/credit-options card; hitting upgrade redirects to Stripe. ([#98](https://github.com/simpel/camic-health/issues/98))
- **Paywall gating is a hard stop:** hitting a paywalled limit mid-chat renders the upgrade card via tool call *and* disables the composer until the user upgrades or the limit resolves. ([#106](https://github.com/simpel/camic-health/issues/106))
- The specific pricing/credit tiers and their Stripe mechanics are owned by the parallel [Credits-based subscription billing: migration plan](https://github.com/simpel/camic-health/issues/81) — this spec only fixes where and how the upgrade surface appears.

## Technique catalog

`/techniques` stays public and nav-linked (reference page, like `/pricing` and `/learn`). The detail page's old "Start a session" button is removed (it violated the chat-only session-entry rule), replaced by a prefilled-but-not-sent composer CTA reusing `ChatClient`'s `initialInput` prop — shown for every visitor: logged-out lands on the homepage composer, logged-in on the main thread. ([#121](https://github.com/simpel/camic-health/issues/121))

## Deep-link page redesign

([full discussion](https://github.com/simpel/camic-health/issues/123), prototype on branch `prototype/simplified-page-shell`)

**Shared shell** applied to all six deep-link pages (`/you/insights`, `/you/check-ins`, `/you/goals`, `/you/sessions`, `/you/billing`, `/you/settings`), sitting below the nav-chrome top bar:

- No page-header block (title/breadcrumb/description card) — content sits directly on the page background, per the design system's "most content lives on the page, not inside cards."
- One line stands in for all nav: `← Back to chat / <Page name>`.

Per-page specifics:

- **`/you/sessions`** groups into **In progress** (resumable, tap to resume) and **Completed** (date + one-line `outcomeSummary`) — dense rows, no table chrome.
- **`/you/settings`** becomes flat label/value rows, divided by hairlines, no Card wrapper: progress-report cadence, check-in reminder cadence (new field, moved here per the onboarding simplification above), check-in email, session invites.
- The other four pages (insights, check-ins, goals, billing) inherit the shell directly as simpler data views — no separate design work needed.

## Out of scope

- The migration/implementation itself — this document is the spec to hand off, not the execution plan.
- Exact per-tool credit costs, tier definitions, Stripe mechanics — owned by [Credits-based subscription billing: migration plan](https://github.com/simpel/camic-health/issues/81).

## Open items

None. Every question raised while charting this map was resolved during the session — see [issue #94](https://github.com/simpel/camic-health/issues/94) for the full decision index.
