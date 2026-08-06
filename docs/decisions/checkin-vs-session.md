# Decision note: a check-in is not a session

## Problem

The check-in reminder email's only call to action pointed at `/you`, and `/you`
had no check-in action on it. That was not a copy problem — **there was no
in-app check-in UI anywhere in the product.** A `MoodCheckin` row could only be
created three ways:

1. the MCP `checkins_save` tool, i.e. by talking to Claude;
2. the in-app chat's equivalent tool, i.e. by talking to the assistant;
3. the ten score buttons in the *weekly check-in* email.

So the app asked people to check in, and then offered them only one real
action: "Start new session". The single lightest thing a user can do — say how
they're doing on a 1–10 scale — was reachable only by committing to the
heaviest thing the product offers.

The email layer had drifted the same way. Two systems existed for one job:

- `checkin-reminders` — a plain nudge with one CTA to `/you` (the dead end).
- `checkin-prompts` — ten score buttons that logged the score, spent an LLM
  call on a reaction, created a `ChatThread`, and dropped the user into it.

A user opted into both got two different check-in emails in the same week, and
the one that "worked" turned a single inbox tap into an AI conversation nobody
asked for.

## The distinction

**Check-in** — seconds, no LLM, terminal by design. A 1–10 rating plus an
optional note and tags. It is *instrumentation*: the raw signal that patterns
are computed from. Success looks like frequency and streaks.

**Session** — minutes, real emotional work, LLM-backed, open-ended. It is
*intervention*. Success looks like completion and follow-through.

The axis that matters is **cost to the user**, not what the data looks like
afterwards. A check-in costs almost nothing; a session costs attention and
willingness. Conflating them means charging session prices for check-in intent.

## The rule

> **A check-in must never silently become a session.**

Concretely:

- Tapping a score — in the app or in an email — logs the score and stops. It
  never creates a `ChatThread` and never spends a token.
- A session is always something the user opts into, from a page that has
  already told them what it is about.
- The only thing allowed to *ask* for a session is a pattern the check-ins
  themselves produced (see `computeEarlyWarning` / `computeTagCorrelations` in
  `packages/ai/src/insights/patterns.ts`). Insight earns the invitation;
  a schedule does not.

## Why check-ins are free

The write side was already ungated — free users' check-ins have always been
recorded silently so their history is complete if they upgrade. Making the
*read* side free too (the widget, their own streak, their own chart) costs
nothing that wasn't already being stored, and it aligns the tiers with the
distinction above:

- **Free** — the habit loop. Check in, see your own history. This is what
  builds the dataset.
- **Paid** — the interpretation of that data: insights, sessions, chat,
  reports.

A free user who has checked in daily for a month and is then shown "there's
something here — this is what it takes to look at it" is a far stronger upgrade
moment than an empty locked dashboard, which is what `YouTeaser` used to be.

## Consequences

- `CheckinReminderPreference` / `CheckinReminder` and their cron and email are
  deleted. The surviving check-in email carries the cadence (off/daily/weekly)
  that the reminder system used to own.
- `generateCheckinReactionMessage` and the `checkin_reaction` model feature are
  deleted — nothing on the check-in path calls an LLM any more.
- Score clicks land on `/check-in/{id}`, a confirm page, where the
  session is *offered* rather than entered. (Since superseded: the confirm
  page was removed and score clicks now land back on `/`, with the score
  surfaced through chat — see `apps/web/app/api/checkin-prompts/click/route.ts`.
  A session is still only ever offered, never entered, on that path.)
- `FEATURE_TIER.checkins` is `"free"`. (Since superseded: `FEATURE_TIER` was
  removed entirely along with the whole free/paid feature gate — see issue
  #113 — check-ins were never gated to begin with, so nothing changed in
  practice.)
