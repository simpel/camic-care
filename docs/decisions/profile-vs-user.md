# Decision note: split `User` (login) from `Profile` (owns everything)

## Problem

Anonymous users are device/cookie-bound. MCP-first guests who later want to
convert or pay hit three walls:

1. **Cross-device gap** — the guest identity is a cookie in the browser where
   the MCP OAuth happened. Opening the site elsewhere (no cookie, no email) is
   an unrecognizable new person; their guest history is stranded.
2. **Convert = delete + re-mint** — Better Auth's anonymous plugin hard-deletes
   the anon `User` on link and issues a **new** id, so `auth.ts` `onLinkAccount`
   has to hand-migrate ~15 owned tables or data is lost. Fragile and grows with
   every new user-owned table.
3. **Stale MCP token** — the guest's `OauthAccessToken` points at the anon
   `User`; deleting it breaks the connected MCP client until re-auth.

## What a Profile layer does — and doesn't

`User` = disposable credential holder (what you log in with: guest cookie,
Google, magic-link). `Profile` = the durable entity that owns payments, usage,
and all app data. Many `User`s → one `Profile`.

**Fixes**
- **#2** — data hangs off `Profile`, so deleting the anon `User` no longer
  touches it. Convert = attach the new Google `User` to the *same* `Profile`.
  15-table migration collapses to one FK re-point. The "new id on convert" stops
  mattering because the permanent id is the Profile's, not the User's.
- **#3** — if we *stop deleting* the anon `User` and instead attach both `User`s
  to the Profile, the guest's `OauthAccessToken` stays valid and MCP keeps
  working across the conversion.
- Subscription lives on `Profile`, so any future credential swap / second device
  never disturbs billing.

**Does NOT fix**
- **#1, the cross-device gap.** Profile sits *underneath* credentials; it cannot
  manufacture one. Recognizing the same human in a new browser still needs a
  durable credential (email) or a claim-link bridge. Profile is a data-ownership
  refactor, not an identity mechanism.

So Profile is the foundation that makes the fixes cheap — it is **not** a
substitute for getting an email early.

## Schema sketch

```prisma
model Profile {
  id        String   @id @default(cuid())
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  users User[] // one or more credential holders resolve to this profile

  // Everything durable moves off User onto Profile:
  subscription     Subscription?
  billingAccount   BillingAccount?
  freePaidTier     FreePaidTier?
  llmUsages        LlmUsage[]
  techniqueUsages  TechniqueUsage[]
  mcpToolEvents    McpToolEvent[]
  conversationSummaries ConversationSummary[]
  chatThreads      ChatThread[]
  moodCheckins     MoodCheckin[]
  goals            Goal[]
  insights         Insight[]
  narrativeReports NarrativeReport[]
  crisisSignalEvents CrisisSignalEvent[]
  // ...every current User-owned relation lands here

  @@map("profile")
}

model User {
  id          String   @id @default(cuid())
  email       String   @unique
  isAnonymous Boolean? @default(false)

  // NEW: every User resolves to exactly one Profile.
  profileId String
  profile   Profile @relation(fields: [profileId], references: [id], onDelete: Cascade)

  // KEEP on User (these are credential/session concerns, not durable data):
  sessions          Session[]
  accounts          Account[]
  oauthaccesstokens OauthAccessToken[]
  oauthconsents     OauthConsent[]

  @@index([profileId])
  @@map("user")
}
```

Ownership split rule of thumb:
- **Stays on `User`**: `Session`, `Account`, `OauthAccessToken`, `OauthConsent`
  — anything that authenticates *this credential*.
- **Moves to `Profile`**: every business/data table currently keyed by
  `userId`. Query layer (`@repo/db/queries`) switches its explicit `userId`
  param to `profileId`.

## Behaviour changes that come with it

1. **`onLinkAccount` (`apps/web/lib/auth.ts`)** — replace the ~15-table
   `updateMany` block with: resolve the anon user's `profileId`, attach the new
   user to that same Profile (or re-point the new user's `profileId`), and
   **do not delete** the anon user (keep its MCP token alive). Reduces to a
   couple of statements.
2. **Session → profile resolution** — one helper that turns a Better Auth
   session into the active `profileId`; all data reads/writes go through it.
3. **Billing / entitlements** — `getEntitlements`, checkout, webhook, cron keyed
   by `profileId` instead of `userId`.
4. **Migration** — backfill: one `Profile` per existing `User`, set
   `User.profileId`, then re-point every owned FK from `userId` → `profileId`.
   Data-preserving; needs the `--create-only` + hand-edited backfill flow noted
   in `packages/db/CLAUDE.md`.

## Still required alongside Profile (the identity half)

Profile does not close the cross-device gap. Pair it with **one** of:
- **Email-identity for MCP onboarding** (recommended) — hide the guest option
  when the sign-in is resuming an MCP OAuth flow, so MCP users get a recoverable
  email/Google identity from the start. Smallest change, kills the whole class.
- **Claim-link bridge** — mint a magic-link-style token for the guest's user id,
  surface it via MCP, so clicking it in any browser plants that guest session
  and lets them convert there.

Plus (UX): prompt guest → real account at a **value moment** (first saved
session, before checkout), not at the paywall.

## Status

Proposed. UI already shipped: the sign-in "Continue as guest" button now opens a
confirmation dialog spelling out the guest limitations (device-bound,
unrecoverable, can't pay) before creating the anonymous user.
