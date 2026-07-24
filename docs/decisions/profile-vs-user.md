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

## The MCP-first upgrade problem

A guest who connected the MCP from **inside Claude** (picked "guest" during the
OAuth flow) may **never have touched, or no longer holds, a browser session**.
Her only durable handle is the OAuth access token Claude holds. So:

- The upgrade **entry point must be an MCP tool** — the website can't start it,
  because she is never there. This is the crux.
- Better Auth's native anon→real linking only fires when the **anon session
  cookie is present** in the browser doing the Google/magic-link sign-in. She
  has no such cookie, so a cold browser sign-in just creates a **new empty
  account** and orphans her guest history.

### Without Profile — needs a claim-link bridge (clunky)

1. MCP tool `upgrade_account` runs server-side with her anon userId (from the
   token), mints a one-time token bound to that userId, returns a URL.
2. She clicks it → a `/claim` route validates the token and **plants the anon
   session cookie** into that browser.
3. Signing in with Google *in that browser* now fires native linking.

Still leaves the MCP token dead after convert (Better Auth deletes the anon
user), so Claude must re-auth.

### With Profile — "email me a link" is the whole flow

The link key becomes *which Profile*, and we know it server-side from the MCP
token. No cookie bridge, no return to the original browser:

1. MCP tool `upgrade_account(email)` resolves her `profileId` from the token and
   sends a magic link tagged with a signed reference to that profile.
2. She clicks it in **any** browser, cold. Verification creates the email `User`
   and **attaches it to her existing Profile** instead of a fresh empty one.
3. Her data (all on Profile) is intact, billing attaches to Profile, and her
   Claude MCP token still resolves to the same Profile — **MCP keeps working**.

This is the decisive argument for Profile: it's what makes MCP-first upgrade
possible at all without the user ever coming back to where they started.

### Sketch — `upgrade_account` MCP tool

Lives in `@repo/mcp` (`src/upgrade-account.ts`, registered in `server.ts` like
the others). Thin adapter: read `requestContext` userId, delegate to a query,
re-attach a URL on the way out.

```ts
// src/upgrade-account.ts
import { requestContext } from "./request-context";
import { startAccountUpgrade } from "@repo/db/queries"; // new query-layer fn

export async function upgradeAccount({ email }: { email: string }) {
  const userId = requestContext.getStore()?.userId;
  if (!userId) return null;
  // Resolves the caller's profile, records a pending email→profile link, and
  // sends a magic link tagged with the profile. Idempotent per (profile,email).
  return startAccountUpgrade(userId, email); // -> { sent: true, email }
}
```

Registration (in `server.ts`, mirroring the existing `registerTool` calls):

```ts
server.registerTool(
  "upgrade_account",
  {
    title: "Save / upgrade this guest account",
    description:
      "Turn this anonymous guest into a permanent account so their history is " +
      "recoverable on any device and they can subscribe. Call this when a guest " +
      "user asks to save, keep, secure, or upgrade their account, or wants to pay. " +
      "Takes their email and sends a sign-in link; nothing else is needed. Only " +
      "relevant for anonymous users — a signed-in user is already permanent.",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    inputSchema: { email: z.string().email().describe("Email to attach to this account") },
  },
  withEventLogging("upgrade_account", async ({ email }) => {
    const result = await upgradeAccount({ email });
    if (result === null) {
      return { isError: true, content: [{ type: "text", text: "No authenticated user for this request." }] };
    }
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  }),
);
```

### Sketch — `startAccountUpgrade` query + verification attach

`startAccountUpgrade(userId, email)` (query layer):
- resolve `profileId` from `userId`;
- reuse the existing system magic-link capture path in `apps/web/lib/auth.ts`
  (`systemMagicLinkCaptureHeaders`) to mint a magic-link token **without** Better
  Auth emailing its own boilerplate;
- send our own "Save your account" email carrying a verify URL whose state
  encodes `profileId` (signed, short-TTL — same shape as the report-unsubscribe
  HMAC token in `app/api/reports/unsubscribe`);
- return `{ sent: true, email }`.

On verify (a `/api/account/upgrade/verify` route, or a `magicLink.onVerify`
hook): validate the signed `profileId`, then **attach the email `User` to that
Profile** rather than letting a fresh empty Profile be created —
`user.update({ where: { id: emailUserId }, data: { profileId } })`. The anon
`User` is left in place so its OAuth token keeps resolving to the shared Profile.

### Claim-link variant (only if Profile isn't adopted)

If we ship the tool *before* the Profile split, `upgrade_account` returns a URL
instead of emailing, and a `/claim` route plants the anon session cookie:

```ts
// app/claim/route.ts (sketch) — validates a one-time token, signs the browser
// in as the anon user, then redirects to /sign-in so native anon-linking can
// fire when they continue with Google/magic-link.
```

This is the fallback; prefer the Profile flow.

## Migration — MUST be generated + run against a real DB

The code and schema landed together, but **no Prisma migration is committed**:
the dev sandbox had no `DATABASE_URL`, and this repo forbids hand-written
migrations (see `packages/db/CLAUDE.md`). Before deploying, generate it against
a real database with the sanctioned unsafe-migration flow:

```
cd packages/db
script -q /dev/null npx prisma migrate dev --name profile_split --create-only
```

Then hand-edit the generated `migration.sql` to insert the **backfill** between
the additive DDL and the `NOT NULL` / FK / drop-column steps. Required order:

1. `CREATE TABLE "profile"` (+ new `email`/`name`/`onboardedAt` columns).
2. One profile per existing user; point the user at it and seed identity:
   ```sql
   INSERT INTO "profile" (id, "createdAt", "updatedAt", email, name, "onboardedAt")
   SELECT gen_random_uuid(), now(), now(), u.email, u.name,
          CASE WHEN u."isAnonymous" IS TRUE THEN NULL ELSE now() END
   FROM "user" u;
   -- then set user.profileId to that row (e.g. via a temp mapping or a
   -- per-user UPDATE ... FROM), before the NOT NULL + FK on user.profileId.
   ```
   Note: existing non-anonymous users get `onboardedAt = now()` so they are
   **not** forced back through onboarding; only brand-new / just-converted
   users hit it.
3. For every moved table: add `profileId`, backfill
   `profileId = (SELECT "profileId" FROM "user" WHERE "user".id = t."userId")`,
   then `NOT NULL` + FK to `profile`, then drop the old `userId` column and
   re-create indexes/uniques on `profileId`.

Because each existing user maps 1:1 to a fresh profile, no data is merged or
lost. Verify on a branch/preview DB before production. `Profile.email` backfills
from `User.email`, so the crons' `profile.email ?? member.email` fallback covers
the window before/after the backfill.

## Status

Proposed. UI already shipped: the sign-in "Continue as guest" button now opens a
confirmation dialog spelling out the guest limitations (device-bound,
unrecoverable, can't pay) before creating the anonymous user.

Built: the Profile schema split; the profile-minting `user.create.before` hook;
the re-point-on-convert `onLinkAccount`; email/name on Profile; two-step on-site
onboarding + the `/you` gate. **MCP-token survival on conversion is also done** —
`anonymous({ disableDeleteAnonymousUser: true })` keeps the guest User row (and
its MCP OAuth token) alive after linking, and both the kept anon user and the
new real user resolve to the same shared Profile, so a connected MCP client
keeps working with no re-auth.

Still not built: the `upgrade_account` MCP tool + verify/claim route (the
**cold-browser** MCP-first case — a guest who never had a browser session at
all; needs the claim-link/session-planting bridge, best built with a live DB to
test), and prompting conversion at value moments. Note the token-survival win
above covers every conversion that *does* go through a browser holding the anon
cookie; `upgrade_account` remains only for the never-touched-a-browser path.
