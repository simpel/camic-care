# Features

This document describes every feature of the Camic Health app in detail: what it
does, how it works under the hood, and how billing works.

---

## Pricing: credit tiers, not a feature gate

**There is no free/paid feature split.** Every signed-up user — on the $0
tier or any paid tier — gets every feature below: techniques, memory recall,
mood check-ins, session history and analysis, deep AI insights, in-app chat,
progress reports, goal tracking. The only thing that differs between tiers
is how many AI credits/month they include, and the only thing credits gate
is making an LLM call (see `getEntitlements`/`canUseLlm` in
`packages/billing/src/entitlements.ts`). This replaced an earlier gated-tier
model (see issue #113, "Remove gated-feature tiering") — `FEATURE_TIER`/
`canAccessFeature` no longer exist anywhere in the codebase.

| Tier | Price/mo | Credits/mo |
|---|---|---|
| Free | $0 | 20 |
| Starter | $1.99 | 100 |
| — | $3.90 | 200 |
| — | $7.64 | 400 |
| — | $14.96 | 800 |
| — | $21.49 | 1200 |

Every new signup is auto-enrolled in the free tier immediately
(`packages/billing/src/free-tier.ts`'s `enrollFreeTier`) — a real,
Stripe-backed $0/month subscription, not a synthetic local entitlement — so
every account has credits and a full feature set from first contact.
Upgrading is a backend-created Stripe Checkout Session
(`/api/billing/checkout`); an existing subscriber switches tiers via a
direct backend call (`/api/billing/switch-tier`), never a new Checkout
redirect. Tier definitions (price, name, credits) live entirely in Stripe,
webhook-synced into the local `PriceTier` table
(`packages/billing/src/catalog-sync.ts`) — see
`docs/plans/credits-billing-stripe-setup.md` for the Dashboard setup and
`packages/billing/CLAUDE.md` for the full architecture. There is no public
marketing pricing page (`/pricing` was removed) — tiers are shown, and
upgraded/switched, on `/profile/billing`.

Almost nothing in the product actually spends credits directly — most
reads (session history, goals, check-ins, techniques) are plain database
reads with no LLM call and cost nothing. The credit-spending surfaces are:
in-app chat, deep AI insights (`insights_deep`, `/you/insights`'s data —
themes, effectiveness, patterns), progress report generation, check-in tag
vocabulary generation, and session-invite copywriting. A zero balance blocks
further LLM use until the next billing period (or an upgrade); every other
read/write keeps working regardless.

---

## The MCP server and web app

### MCP server (`/api/mcp`)

Any MCP client (Claude Desktop, claude.ai, …) connects via OAuth (Better
Auth's `mcp` plugin issues per-user tokens). Every tool runs for every user
— the tool list never varies by tier. Credit gating happens **inside** a
handler, not via conditional registration (stateless mode gives no reliable
per-request registration point); currently only `insights_deep` has an
explicit out-of-credits early return (`packages/mcp/src/paid-gate.ts`'s
`outOfCreditsMessage`, linking to `/profile/billing`). Chat/report/insight
generation elsewhere runs through `@repo/ai`'s `run-llm.ts` wrappers, which
reserve credits before calling the model and throw `UsageLimitError` when
the balance can't cover it.

- `techniques_search` / `techniques_get` — The techniques library
  (CBT/DBT/ACT etc.), with semantic search (embeddings, `pgvector`) so a
  paraphrased description ("can't fall asleep, scrolling on my phone") can
  match a technique whose own copy is worded differently. `techniques_get`
  records a `TechniqueUsage` row — the raw signal behind usage analytics.
  `techniques_search` does embed the query text (`@repo/ai/technique-
  embedding`), but that call is a bounded, ungated content-retrieval lookup
  outside `run-llm.ts` — same as technique-catalog embedding generation
  itself — never metered against a user's credits.
- `save_conversation_summary` / `checkins_save` / `goals_save` — Persist a
  session summary, a 1–10 mood check-in with an optional note and tags, or
  an explicitly stated goal. Pure DB writes, no LLM call, no credits spent.
- `recall_conversation_summaries` / `sessions_list` / `sessions_get` /
  `goals_list` — Read back saved summaries, sessions, and goals. Pure SQL,
  no LLM call, no credits spent. (Their response payloads still carry a
  `paid: true` field for backward compatibility with the frozen output
  format connected assistants parse — it's no longer a real gate.)
- `sessions_analyze` — Technique/school breakdown with trend vs. the prior
  window, mood average/trend, summary counts. Pure SQL, no LLM, no credits
  spent. Its output format is frozen — connected assistants parse it.
- `insights_deep` — Themes & emotional trajectory, technique effectiveness,
  and patterns/triggers/goals, each computed by an LLM call over your
  redacted data. The one tool that's actually credit-gated — see the
  paid-tier section below and `outOfCreditsMessage` above.

Every tool call is logged to `McpToolEvent` (tool name, success, duration —
never content). Admin statistics build on this.

### Web app

The main thread is post-login home, split across three routes: **`/`** is
purely the start-a-visit landing (cards + composer), never the live thread.
A logged-in visitor with an ongoing visit is redirected server-side from `/`
straight to **`/you`** — the actual persistent main thread, showing only the
current visit's messages. **`/history`** is the full scrollback instead,
read-only, no composer. **`/sessions`** is the index of every
session/summary across both surfaces, split into "Ongoing" and "Finished";
**`/sessions/{slug}`** is the detail view. Everything that used to live on
an old `/you/*` dashboard (mood check-ins, goals, insights, session history
— pages, not the current chat-first `/you`) is chat-tool-driven instead: the
model surfaces that data itself via the MCP/chat tools above, rendered as
inline cards (`packages/ui/src/chat-cards/`), not dedicated pages.

- **Techniques** (`/techniques`) — Public browsing; admin CRUD at `/admin`.
- **`/you`** — The check-in widget, streak, and mood chart render as chat
  cards driven by tool calls, not a fixed layout — see the main-thread
  description above.
- **Check-in email score buttons** — land the recipient back on `/`
  (via a magic-link sign-in), never on a dedicated confirm page: the score
  is logged and the recipient sees it surfaced through the chat
  (`checkins_list`/`checkins_trend`) rather than a separate page. See
  `docs/decisions/checkin-vs-session.md` for why a check-in never becomes a
  session.
- **`/profile/settings`** / **`/profile/billing`** — The two remaining
  account-management pages: email cadence + the MCP connector URL, and
  Stripe subscription/credits/tier-switching.
- **Anonymous → real accounts** — guests get a working account immediately;
  on sign-up all their data (check-ins, summaries, usage, chat threads, …)
  is reassigned to the real account.

---

## Feature deep-dives

### 1. AI insights (`/you/insights`'s data + the `insights_deep` MCP tool)

Three insight families, computed by a cheap fast-tier model (Haiku-class)
over your **redacted** data and cached per user:

**Themes & emotional trajectory** (`themes`)
- Reads your session summaries and check-in notes over the window (90 days
  by default), extracts recurring themes — each with a label, description,
  how many sessions it appeared in, and first/last seen dates.
- Alongside: a weekly *tone score* (−1..1) derived from your text, plotted
  against your actual numeric mood ratings — so you can see whether how you
  write matches how you rate.

**Technique effectiveness** (`effectiveness`)
- Pure statistics first: for each technique you've used ≥3 times, your
  average mood in the 48h *after* using it vs. your baseline for the window
  → a delta with sample size. Anything under 5 samples is flagged
  `lowConfidence` — the UI says "not enough data yet" rather than showing a
  misleadingly precise number.
- The LLM only phrases the computed numbers into 2–3 grounded
  recommendations; it never sees your summary text for this insight.
- Your top-performing technique is also proactively surfaced in the chat greeting and at the lead of your weekly or monthly progress report, grounded only in these same computed statistics.

**Patterns, triggers & goals** (`patterns`)
- Weekday and time-of-day mood averages (computed in code, not by the LLM).
- Per-tag mood correlations: check-ins can optionally carry structured tags (sleep, social, work stress, physical symptoms), and the insight shows your average mood for each tag.
- Normative notes: when well-supported patterns fire (e.g., Sunday-evening dips, Monday blues, or mood links to sleep), the card occasionally displays a short, pre-written validating note (e.g. "You're not alone in this pattern") to normalize common experiences — never AI-generated, always grounded in research.
- An **early warning**: if your trailing 7-day mood average drops >0.5 vs.
  the prior 7 days (with ≥3 check-ins on each side), a supportive banner
  appears — deliberately phrased as "might be a good time to consider
  reaching out for support", never as a clinical alert.
- LLM extraction of recurring triggers and stated goals (with a
  mentioned/progressing/achieved status) from your text.

**Caching & cost control** — results are stored in the `Insight` table keyed
by user/kind/window with a fingerprint of the source data. Nothing recomputes
unless your data changed (or the 7-day freshness TTL lapses). If you're out
of credits, you see your last cached insight marked "still catching up"
instead of spending more. Insights with too little data skip the LLM
entirely.

**Via MCP** — the `insights_deep` tool returns all three payloads to any
connected assistant; an out-of-credits account gets `outOfCreditsMessage`'s
copy instead, linking to `/profile/billing`.

### 2. In-app AI chat (`/you`, the chat-first home)

A full chat interface for subscribers who don't use Claude — powered by the
Vercel AI SDK + AI Gateway. Chat runs on the `conversation` model tier —
the one place where the model's own judgement (what to say, which tool to
reach for, when to stop) is the product, so it's deliberately not the cheap
tier the background extraction calls use; `/privacy` always names the exact
models in use.

- Same capabilities as the MCP surface: the chat model has tools to search
  and read techniques, list/read your sessions, save summaries, recall past
  conversations, and save mood check-ins (same consent language — it never
  invents a rating).
- The chat greeting may reference your most recent saved session ("last time
  we talked about X") when that session was within the past week, adding
  continuity without requiring you to scroll back. It also opens with up to
  three quick-start buttons ("Pick up from last time", "Log how I'm feeling",
  "Try &lt;technique&gt;"), so a session can start with a tap.
- **Replies are short, and offers are buttons.** The companion answers in a
  few sentences rather than a written plan, and when there are several ways
  forward it offers them as choices instead of listing them in prose — they
  slide up as a sheet from the bottom of the screen, one tap picks one, and
  closing it leaves the same options in the thread if you'd rather type.
  Asking how you're feeling renders the 1–10 scale as buttons too, so a
  check-in is a tap and not a typed number.
- Persona: warm, supportive reflection companion; explicitly **not therapy,
  not diagnosis**; points to professional/crisis resources when appropriate.
  This persona and its ground rules (not-a-therapist framing, the
  crisis-priority behavior, anti-fabrication, the off-topic scope redirect)
  are one shared block (`PERSONA_GROUND_RULES`, `@repo/ai/safety`) spliced
  into both the in-app chat's system prompt and the MCP connector's
  `instructions`, so the assistant carries the same persona and safety
  framing whichever surface you reach it from.
- **Crisis-safety detection** — the chat scans your message text for language
  that may indicate acute distress or self-harm risk, using a deterministic
  keyword match (not a clinical or diagnostic assessment) so it can proactively
  lead its reply with crisis-support resources (hotline numbers). Only a
  content-free audit entry is logged; your message text is never stored for
  this check. **Via MCP**, the same detector runs against the tool-argument
  fields that carry your own words — `checkins_save`'s note,
  `save_conversation_summary`'s title/summary, `goals_save`'s label,
  `intake_note_save`'s content — and on a hit appends the same forced crisis
  directive to that tool's result plus logs the same content-free audit
  entry. It can't be a full per-message backstop the way the in-app chat's
  is: MCP only ever transmits the tool calls the connected model chooses to
  make, never your raw conversational turns, so a disclosure the model
  doesn't turn into a tool call never reaches this server at all. The
  connector's `instructions` (see above) carry the crisis-priority ground
  rule as the mitigation for that gap, relying on the connected model's own
  judgment rather than a deterministic check.
- Threads persist (`ChatThread`/`ChatMessage`), resume across reloads, titles
  auto-set from your first message. Tool activity renders as subtle status
  lines ("Checked your sessions"), not raw JSON.
- **Every in-app chat enters shared memory, not just the ones the model saves.**
  A ChatThread is summarized into a `ConversationSummary` (linked by
  `threadId`, so it's one identity per conversation — no duplicate "session")
  either when the model calls `save_conversation_summary` mid-chat or by a
  background drain (`/api/cron/summaries`, daily) that summarizes any settled
  thread that hasn't been. So a Claude conversation and an in-app chat are
  equally recallable from either surface. The summarizer redacts the
  transcript and only stores the title + summary — the "only summaries reach
  the model, never raw transcripts" rule still holds; recall/insights never
  read the transcript. App summaries deep-link to their thread (the canonical
  page), Claude summaries to the sessions page.
- Tool loops are capped at 8 steps per response; output tokens capped per
  feature — spend can't run away.
- Every user can open chat; an out-of-credits account gets a clear message
  linking to `/profile/billing` instead of a model response (402).

### 3. Progress reports (email)

- A narrative report generated by the smart-tier model, grounded **only** in
  your computed insights and stats for the period — the prompt forbids
  invented claims and diagnosis. Structure: subject, greeting, 3–5 sections
  (each optionally linking a `/learn` article), encouragement.
- **Cadence**: weekly (previous ISO week) by default; monthly (previous
  calendar month) or off in `/profile/settings`, available to every user.
- **Delivery**: React Email template via Resend, with the non-clinical
  disclaimer, a settings link, and a one-click unsubscribe link (HMAC-signed,
  no login needed) + `List-Unsubscribe` header.
- **Scheduling**: a Vercel cron hits `/api/cron/reports` **daily at 06:00
  UTC** (bearer `CRON_SECRET`, fails closed if unset). One run drains all due
  users within a time budget. Duplicate sends are impossible by construction:
  a unique claim row per (user, cadence, period) is created before anything
  else. Users with no activity in a period are quietly skipped. Failures
  release the claim and retry the next day.
- Every sent report is archived (`NarrativeReport.bodyMarkdown`).

### 4. Check-ins, Streaks & Check-in Emails

A **check-in** is the smallest thing a user can do: a 1–10 mood score, plus an
optional note and tags.
It takes seconds, spends no credits, and is deliberately **terminal** — logging
one never starts a conversation.

**Tags are personal, not a fixed list.** There is deliberately no global set of
tag options: a single enum (`sleep`, `social`, `work_stress`,
`physical_symptoms`) described nobody's life in particular. Instead every
profile gets its own vocabulary, generated by one cheap LLM call from their own
redacted check-in notes and session summaries over 90 days — so the chips read
like "deadline week" or "my sister" rather than four generic categories.

- Cached in `CheckinTagVocabulary` with a source fingerprint and a 30-day TTL,
  so it regenerates only when the underlying history actually moved. Refreshed
  off the render path, never blocking a page on a model.
- Below three corpus entries it generates nothing — an empty vocabulary is a
  first-class state, and the user is simply offered no chips rather than a
  guess dressed up as personalization.
- The server validates submitted tags against that user's own vocabulary, so
  the column can't fill with arbitrary strings.
- `checkins_save` (MCP and the chat tool) accepts free-form tag strings and is
  told to reuse the person's own words, so a tag Claude records and one tapped
  in the app land in the same vocabulary.

There are three ways to record one, all writing the same `MoodCheckin` row via
`saveMoodCheckin`:

- **The `/you` widget** — the primary path. Tap a number; it saves immediately,
  then offers an optional note and tags.
- **The check-in email** — ten score buttons in the inbox (below).
- **`checkins_save`** — from Claude over MCP, or the in-app chat's tool, when a
  user states a mood in conversation.

A **streak** is a count of consecutive days with at least one check-in. It's
computed passively (in code, no LLM, deduped by UTC day) and surfaced on `/you`
and occasionally in the chat greeting at milestones — 3, 7, 14, and 30+ days.
It's reflection tooling, not a commitment device.

A **check-in email** is an opt-in nudge to someone who hasn't checked in yet
during the current period. It carries the ten 1–10 buttons directly: one click
signs the recipient in via a magic link, records the score, and lands them back
on `/`, where the chat surfaces the score rather than a dedicated confirm page.
Nothing on this path calls an LLM.

It's **off by default**, with a cadence of off / daily / weekly set in
`/profile/settings` or at onboarding, available to every user, and it's a
separate subscription from progress reports. Only opted-in users who haven't
already checked in that period get one — check in today, and you won't be
asked today.

- **Delivery**: React Email template via Resend (same non-clinical disclaimer,
  settings link, one-click HMAC-signed unsubscribe without login, and
  `List-Unsubscribe` header as progress reports).
- **Scheduling**: a Vercel cron hits `/api/cron/checkin-prompts` **daily at
  14:00 UTC**; each user's cadence decides whether they're due that day. One run
  drains a batch within a time budget, and the unique claim row on
  `CheckinPrompt(profileId, periodStart)` makes retries and overlapping
  runs safe.
- Every send is recorded on that same row, along with the score if the
  recipient clicked one.

Why a check-in never turns into a session: see
`docs/decisions/checkin-vs-session.md`.

**Session invites** are the one thing allowed to invite someone into a
session — never a schedule, only a pattern the check-ins themselves
produced (`docs/decisions/checkin-vs-session.md`). Detection is **pure
code, no LLM**: a daily cron (`/api/cron/session-invites`) reuses the same
two detectors the patterns insight already computes
(`computeEarlyWarning`/`computeTagCorrelations`,
`packages/ai/src/insights/patterns.ts`) — an active early-warning dip wins
outright, otherwise the worst check-in tag counts only if it has ≥3
check-ins and averages at least a point below the window overall. No
pattern, no invite. Only once a pattern clears that bar does the feature
spend its **one LLM call** (`amazon/nova-micro`, the "session_invite"
model feature), grounded only in the detected pattern plus the user's
windowed mood stats — no free text, no PII — to write the invite email's
copy and the exact opening line the in-app chat companion will greet them
with if they click through, so accepting still costs zero extra credits.

- **Cooldowns**: an invite is claimed per (profile, day) for idempotency;
  a sent invite blocks another for 14 days, and a `ChatThread` touched in
  the last 7 days skips the nudge outright — someone already in a session
  doesn't need one. Out-of-credits users are skipped rather than invited
  into a session they couldn't actually have.
- **The check-in email always wins a same-day tie**: if a user already got
  a check-in-prompt email today, the session-invite cron skips them for
  today only — the check-in email is the lower-friction ask, and it's
  what feeds the very check-in data an invite is derived from.
- **Off by default, settings-only** — deliberately not asked about at
  onboarding, since a schedule never earns the right to ask for a session,
  only a detected pattern does.
- **Delivery**: React Email template via Resend (same non-clinical
  disclaimer, settings link, one-click HMAC-signed unsubscribe without
  login, and `List-Unsubscribe` header as the other two email types), one
  CTA button.
- **Scheduling**: a Vercel cron hits `/api/cron/session-invites` **daily at
  16:00 UTC**, after `checkin-prompts` (14:00 UTC) so the same-day tie
  above sees today's check-in-email sends. The unique claim row on
  `SessionInvite(profileId, periodStart)` makes retries and overlapping
  runs safe.

### 5. Billing (Stripe)

- **Account connection** (keys, webhook registration) is owned by the
  Stripe native integration on Vercel, scoped per environment (sandbox on
  Preview/Development, live on Production) — see
  `packages/billing/CLAUDE.md` for the ownership split. This app never
  provisions its own Stripe keys or webhook endpoints.
- **What we sell**: five paid credit tiers ($1.99–$21.49/month, 100–1200
  credits) plus a $0/month free tier every signup auto-enrolls in — see the
  tier table at the top of this doc. Stripe is the source of truth; a
  webhook-driven sync keeps the local `PriceTier` catalog current.
- **Signup**: a backend-created Stripe Checkout Session
  (`/api/billing/checkout`), real `metadata.profileId` attribution stamped
  on both the session and the subscription it creates.
- **Switching tiers**: a direct backend call (`/api/billing/switch-tier`),
  not a new Checkout Session — see `docs/plans/credits-billing-migration.md`
  for why credits aren't written on that path directly.
- **Management**: a scoped Stripe Customer Portal session
  (`/api/billing/portal`) for cancellation, payment method, and invoices —
  deliberately excludes plan-switching, since that's `/api/billing/switch-tier`'s
  job, not the Portal's.
- **A tier's credits are what it includes — there is no billed overage.**
  An LLM-costing call debits `BillingAccount.creditMilliBalance`; a zero
  balance blocks further LLM use until the period resets or the account
  upgrades/switches tiers. Every non-LLM read/write stays available
  regardless of balance.
- **Metering**: every model call (chat, insights, reports) records its exact
  token counts — including cached-input and reasoning splits — plus the cost
  those tokens came to on that model, into the local `LlmUsage` table, and
  debits the credit cost from the balance. This is the only record of what a
  call cost, read by the admin cost/margin views below.
- **You get told before you run out.** At 80% of a period's included
  credits, a short email says where you are and when it resets. Once per
  period, and it's transactional: no unsubscribe, because it's about the
  plan you're paying for.
- **Enforcement** is entirely local (`getEntitlements`: a plain read of
  `BillingAccount.creditMilliBalance`) — no Stripe API call ever sits on a
  request path.
- **Checkout & management**: `/profile/billing` shows the tier catalog,
  current tier, credit balance, a usage bar with a per-feature breakdown,
  and buttons for upgrade/switch/manage (Portal).
- **Webhooks** keep the local `Subscription`/`PriceTier` rows in sync
  (idempotent via a processed-event table; re-fetches the subscription
  rather than trusting event order).
- **Admin cost/margin visibility**: `/admin/billing` shows this month's total
  AI cost (all accounts, by model), active-subscriber counts per tier, and a
  margin summary — MRR (active subscriptions × their tier price) vs. total
  AI cost. `/admin/users/[userId]` shows one user's monthly cost trend
  against the tier price they pay, flagged when a paid user is a net loss.

### 6. Support articles (`/learn`)

Six MDX articles — statically rendered, SEO-friendly, written to be honest
marketing *and* user education. Each explains what an insight is, how it's
computed (in plain language), how to read it, and what it can't tell you:

1. **Themes & Topics** — `/learn/themes-and-topics`
2. **Emotional Trajectory** — `/learn/emotional-trajectory`
3. **Technique Effectiveness** — `/learn/technique-effectiveness` (includes
   the honest small-sample-size section)
4. **Mood Patterns** — `/learn/mood-patterns` (early warning explained,
   explicitly not a clinical alert)
5. **Triggers & Goals** — `/learn/triggers-and-goals`
6. **Progress Reports** — `/learn/progress-reports`

They're linked from: the homepage (card section at the bottom — top 3 with
"View more"), every insight card's "How this works" footer, report email
sections, and the chat persona's repertoire. Every article carries the
reflection-tooling-not-clinical-assessment disclaimer.

---

## Privacy posture

- Prompts receive **only** redacted free text (emails/phones stripped) and
  day-granularity dates — never names, emails, or user IDs.
- Prompt/response bodies are never logged; `LlmUsage` stores token counts
  only, mirroring the MCP event log's long-standing "no content" rule.
- Derived data (insight payloads, report bodies, chat messages) cascades on
  account deletion.
- Every user-facing AI surface repeats the non-clinical framing; the early
  warning is supportive, not diagnostic.

---

## Operations quick reference

| Thing | Where |
|---|---|
| Tier catalog (price, credits) | Stripe Dashboard → webhook-synced to `PriceTier` (`packages/billing/src/catalog-sync.ts`) |
| Legacy plan constants (informational only) | `packages/billing/src/plans.ts` |
| Model choice per feature | `packages/ai/src/models.ts` |
| Insight cache TTL / thresholds | `packages/ai/src/insights/` |
| Report cron schedule | `vercel.json` (daily 06:00 UTC) |
| Stripe Dashboard setup (tiers, webhook, portal) | `docs/plans/credits-billing-stripe-setup.md` |
| Required env vars | root `.env.example` |
| Run a report drain manually | `curl -H "Authorization: Bearer $CRON_SECRET" <app>/api/cron/reports` |
