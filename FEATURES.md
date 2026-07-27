# Features

This document describes every feature of the therapy app in detail: what it
does, how it works under the hood, and how the free and paid tiers differ.

---

## The two tiers at a glance

| | **Free** | **With Insights — $9/month** |
|---|---|---|
| Techniques library (`techniques_search`/`get`, via Claude or the web) | ✔ | ✔ |
| Mood check-ins — log, streak & own history (`/you` widget, `checkins_save`) | ✔ | ✔ |
| Personalized check-in tags (generated from your own history) | — | ✔ |
| Mood trend over 90 days | — | ✔ |
| Save conversations (`save_conversation_summary`) | ✔ recorded silently | ✔ |
| Memory recall (`recall_conversation_summaries`) | — upgrade note | ✔ |
| Session history (`sessions_list`/`get`) | — upgrade note | ✔ |
| Session analysis (`sessions_analyze`) | — upgrade note | ✔ |
| Goal tracking (`goals_save`/`goals_list`) | ✔ recorded silently | ✔ |
| Dashboard home (`/you`) — check-in widget, streak, own mood chart | ✔ | ✔ |
| Session history & technique usage on `/you` | Locked (upgrade prompt) | ✔ |
| AI insights (themes, trajectory, effectiveness, patterns) | — | ✔ |
| In-app AI chat | — | ✔ |
| Emailed progress reports | — | ✔ weekly or monthly |
| Check-in emails (1–10 score buttons in the inbox) | — | ✔ daily or weekly (opt-in) |
| Session invites (pattern-triggered) | — | ✔ opt-in |
| Included AI usage | — | $5.40 of model usage / month |
| Extra usage | — | Off by default; opt in with your own spend cap ($5/$10/$20), then $1.67 per additional $1 of AI usage |

The dividing line is **instrumentation vs. interpretation**. Check-ins are
the free habit loop: anyone can log a 1–10 score on `/you`, and see their own
streak and mood chart back. They're cheap to record, they cost no tokens, and
they're the raw signal everything else is derived from. What's paid is what
the app *does* with that signal — insights, session history and analysis,
memory recall, chat, reports — plus technique lookups, which stay free for
everyone.

A free user therefore lands on a `/you` with real content on it: the check-in
widget, their streak, their own chart. The locked pieces (session history,
chat, insights) show an upgrade pitch built from their own activity counts.
**And the remaining write tools are still never gated**: a free user's
`save_conversation_summary` and `goals_save` calls record silently in the
background, so their history is complete the moment they upgrade — they just
can't read it back before then.

Why this split: a user who has checked in daily for a month and is then shown
"there's a pattern here, and this is what it takes to look at it" is a far
stronger upgrade moment than an empty locked dashboard. See
`docs/decisions/checkin-vs-session.md`.

**Single source of truth:** which tier each capability sits in is
`FEATURE_TIER` in `packages/billing/src/features.ts`. Flip a value there and
every gate follows — the MCP read tools (`canAccessFeature`), the `/you`
routes, and the `/pricing` columns (derived via `@repo/billing/features`).
Making memory recall free again, for example, is a one-line change.

---

## The MCP server and web app

### MCP server (`/api/mcp`)

Any MCP client (Claude Desktop, claude.ai, …) connects via OAuth (Better
Auth's `mcp` plugin issues per-user tokens). The techniques tools and the
*write* tools run for everyone; the read/access tools are With Insights and
return a short upgrade note on the Free plan:

- `techniques_search` / `techniques_get` — **Free.** The techniques library
  (CBT/DBT/ACT etc.), with fuzzy search (`pg_trgm`). `techniques_get` records
  a `TechniqueUsage` row — the raw signal behind usage analytics.
- `save_conversation_summary` / `checkins_save` — **Write, never gated.**
  Persist a session summary, or a 1–10 mood check-in with an optional note
  and tags. These run on every plan. Check-ins are fully free — a free user
  can read theirs back on `/you` too — while summaries accumulate silently so
  a free user's history is complete when they upgrade, even though they can't
  read it back yet. No raw transcripts are ever stored — only the title +
  summary the assistant writes with consent, and it only saves a mood rating
  the user actually gave.
- `recall_conversation_summaries` — **With Insights (memory).** Recall past
  summaries in a future thread. On the Free plan this returns an upgrade note
  instead of entries.
- `sessions_list` / `sessions_get` — **With Insights.** Browsing/reading
  saved sessions.
- `goals_save` / `goals_list` — **Write, never gated** / **With Insights.**
  Save an explicitly stated goal with a status (mentioned, progressing, or
  achieved) for tracking over time; list saved goals and their progress.
  Saves run on every plan — a free user's goals accumulate silently so their
  history is complete when they upgrade; they just can't see the list yet.
- `sessions_analyze` — **With Insights.** Technique/school breakdown with
  trend vs. the prior window, mood average/trend, summary counts. Pure SQL,
  no LLM — but it reads your own history, so it sits in the paid tier. Its
  output format is frozen — connected assistants parse it.
- `insights_deep` — **With Insights.** See the paid-tier section below.

Every tool call is logged to `McpToolEvent` (tool name, success, duration —
never content). Admin statistics build on this. Gating lives inside each
handler via `canAccessFeature` (from `@repo/billing`), not conditional tool
registration — the tool list stays stable and only behavior changes by plan.

### Web app

- **Techniques** (`/techniques`) — **Free.** Public browsing; admin CRUD at
  `/admin`.
- **Check-in home** (`/you`) — **Mixed, and deliberately about one thing.**
  Both tiers land here: the check-in widget first, then the streak, the last
  score, and the user's own check-in graph on one row — all free, all cheap
  in-code reads with no LLM call. Below that, the 90-day mood trend read out
  of those same check-ins, which is paid (interpretation, not raw data). Free
  users see it as a locked panel: dummy data under a gradient with one
  message and one CTA, the same pattern every locked surface uses.
  Session history is **not** on this page — it lives at `/you/sessions` and in
  the header nav, and duplicating it here made the page about two things.
- **Sessions** (`/you/session`, `/you/sessions`) — **With Insights.** Start a
  session, browse past ones. `/you/session` renders a paywall for free users,
  so `/you`'s CTA points them at `/pricing` instead.
- **Check-in confirm** (`/you/checkin/{promptId}`) — **Free.** Where a score
  button in the check-in email lands. Shows the score already recorded, takes
  an optional note and tags, and offers a session as an explicit choice.
- **Anonymous → real accounts** — guests get a working account immediately;
  on sign-up all their data (check-ins, summaries, usage, chat threads, …)
  is reassigned to the real account. (This work fixed a bug where anonymous
  users' mood check-ins were silently deleted on sign-up.)

---

## Paid tier: With Insights

### 1. AI insights (`/you/insights` + the `insights_deep` MCP tool)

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
of tokens, you see your last cached insight marked "still catching up"
instead of burning overage. Insights with too little data skip the LLM
entirely.

**Via MCP** — the `insights_deep` tool returns all three payloads to any
connected assistant. Free users get a friendly explanation + `/pricing` link
(which doubles as in-conversation discovery).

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
- **Crisis-safety detection** — the chat scans your message text for language
  that may indicate acute distress or self-harm risk, using a deterministic
  keyword match (not a clinical or diagnostic assessment) so it can proactively
  lead its reply with crisis-support resources (hotline numbers). Only a
  content-free audit entry is logged; your message text is never stored for
  this check. This detection runs only in the in-app chat, not via the MCP
  connector.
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
- Free users see a paywall page; the API enforces it regardless (403), and
  out-of-tokens users get a clear message linking to Billing (402).

### 3. Progress reports (email)

- A narrative report generated by the smart-tier model, grounded **only** in
  your computed insights and stats for the period — the prompt forbids
  invented claims and diagnosis. Structure: subject, greeting, 3–5 sections
  (each optionally linking a `/learn` article), encouragement.
- **Cadence**: weekly (previous ISO week) by default; monthly (previous
  calendar month) or off in `/you/settings`. Free users can set the
  preference; it becomes active when they subscribe.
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
- The same cron run sweeps any LLM-usage rows that weren't yet reported to
  the Stripe meter (reconciliation).

### 4. Check-ins, Streaks & Check-in Emails

A **check-in** is the smallest thing a user can do: a 1–10 mood score, plus an
optional note and tags.
It takes seconds, spends no tokens, and is deliberately **terminal** — logging
one never starts a conversation. Check-ins are the instrumentation the rest of
the product reads from, so they're free on every plan.

**Tags are personal, not a fixed list.** There is deliberately no global set of
tag options: a single enum (`sleep`, `social`, `work_stress`,
`physical_symptoms`) described nobody's life in particular. Instead each paid
profile gets its own vocabulary, generated by one cheap LLM call from their own
redacted check-in notes and session summaries over 90 days — so the chips read
like "deadline week" or "my sister" rather than four generic categories.

- Cached in `CheckinTagVocabulary` with a source fingerprint and a 30-day TTL,
  so it regenerates only when the underlying history actually moved. Refreshed
  off the render path (`after()` on `/you`), never blocking a page on a model.
- Below three corpus entries it generates nothing — an empty vocabulary is a
  first-class state, and the user is simply offered no chips rather than a
  guess dressed up as personalization.
- Tagging is paid (`checkinTags` in `FEATURE_TIER`). Free users log a rating
  and a note; they're offered no tags at all rather than a generic list. The
  server validates submitted tags against that user's own vocabulary, so the
  column can't fill with arbitrary strings.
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
signs the recipient in via a magic link, records the score, and lands them on
`/you/checkin/{id}`, a confirm page where they can add a note and tags — and
where a session is *offered*, never entered. Nothing on this path calls an LLM.

It's **off by default**, with a cadence of off / daily / weekly set in
`/you/settings` or at onboarding, and it's a separate subscription from
progress reports. Only paid, opted-in users who haven't already checked in that
period get one — check in today, and you won't be asked today.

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
with if they click through, so accepting still costs zero extra tokens.

- **Cooldowns**: an invite is claimed per (profile, day) for idempotency;
  a sent invite blocks another for 14 days, and a `ChatThread` touched in
  the last 7 days skips the nudge outright — someone already in a session
  doesn't need one. Out-of-tokens users are skipped rather than invited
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
- **Products/prices** (account "Therapy", `acct_1TvZX7B1XS1qfRE3` — one set
  of objects per Stripe mode, sandbox and live are separate):
  - Product **With Insights**
  - Base **$9/month**
  - Metered price on the `therapy_usage_micro_usd` billing meter (sums payload
    key `value`, one unit = one micro-USD of model cost) with graduated tiers:
    the first **$5.40 of AI usage $0**, then **$1.67 per $1**.
  - All four objects come from `pnpm --filter @repo/billing setup:stripe`
    (idempotent, run once per mode); resulting price IDs go into
    `STRIPE_PRICE_BASE`/`STRIPE_PRICE_METERED` for the matching Vercel
    environment.
- **What the $9 buys: $5.40 of AI usage, at what the models cost.** 60% of the
  fee comes back as model usage, and the rest is what runs the product. Usage
  burns that budget at the rate of whichever model served the request — so a
  cheap background call costs a fraction of an expensive chat turn, and the
  same $9 stretches much further on the cheap features than a flat token
  allowance ever let it.
  - This replaced a flat 2,000,000-token allowance. A token isn't a unit of
    value: the same 2M was worth 8 cents of real work on the cheapest model and
    $7.44 on an expensive one — identical price to you, a 90x difference in
    what was delivered. Charging for the usage itself makes the deal the same
    deal whichever model is behind a feature.
  - The trade-off, stated plainly: how many chat messages your budget buys
    depends on the model in use, so upgrading the chat model to a better one
    means each message costs a little more of the same $5.40.
- **Metering**: every model call (chat, insights, reports) records its exact
  token counts — including cached-input and reasoning splits — plus the cost
  those tokens came to on that model, and pushes an idempotent meter event to
  Stripe. All usage is reported; the $0 first tier implements the allowance, so
  invoices are self-explanatory and the allowance resets automatically each
  period.
- **Extra usage is opt-in _and_ capped by you.** With it off — the default —
  AI features simply pause when the included usage is spent (insights serve
  cached results, chat and report generation decline politely), the metered
  line item stays $0, and you cannot be charged more than the plan price.
  Turning it on is one decision with two parts: yes to billing beyond the
  allowance, *and* the most you're willing to add in a period ($5, $10 or
  $20). Usage then bills at $1.67 per $1 — the same 60/40 split as the
  included budget, so it's never sold below cost — and stops dead at your
  limit, so the worst case is a number you picked rather than a surprise.
- **You get told before either limit lands.** At 80% of your included usage —
  and at 80% of your own cap, if extra usage is on — a short email says where
  you are, when it resets, and what happens next. Once per threshold per
  period, and it's transactional: no unsubscribe, because it's about the plan
  you're paying for.
- **Enforcement** is entirely local (`getEntitlements`: subscription status +
  a cost sum over the current period) — no Stripe API call ever sits on a
  request path.
- **Checkout & management**: `/pricing` → Stripe Checkout (anonymous accounts
  must upgrade to a real account first); `/you/billing` shows status,
  renewal, a usage bar (spent/included, in dollars) with a per-feature
  breakdown, the
  overage toggle, and the Stripe customer portal for cancel/payment changes.
- **Webhooks** keep the local `Subscription` row in sync (idempotent via a
  processed-event table; re-fetches the subscription rather than trusting
  event order).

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
"View more"), the pricing page's feature rows, every insight card's "How
this works" footer, report email sections, and the chat persona's repertoire.
Every article carries the reflection-tooling-not-clinical-assessment
disclaimer.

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
| Plan constants (allowance, meter name) | `packages/billing/src/plans.ts` |
| Model choice per feature | `packages/ai/src/models.ts` |
| Insight cache TTL / thresholds | `packages/ai/src/insights/` |
| Report cron schedule | `vercel.json` (daily 06:00 UTC) |
| Stripe object setup | `pnpm --filter @repo/billing setup:stripe` |
| Required env vars | root `.env.example` |
| Run a report drain manually | `curl -H "Authorization: Bearer $CRON_SECRET" <app>/api/cron/reports` |

**Still to do before go-live**: connect live mode to the Production
environment through the Stripe native integration's own settings (Vercel
project → Settings → Integrations → Stripe) — it owns `STRIPE_SECRET_KEY`/
`STRIPE_WEBHOOK_SECRET`/webhook registration per environment, don't hand-set
those. Then run `pnpm --filter @repo/billing setup:stripe` once in live
mode to create the live product/meter/prices, and set the resulting
`STRIPE_PRICE_BASE`/`STRIPE_PRICE_METERED` on the Production environment.
`CRON_SECRET`/`REPORT_UNSUBSCRIBE_SECRET` are unrelated to Stripe and are
already required in every environment.
