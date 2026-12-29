import { randomInt } from "node:crypto";
import { prisma } from "../index";

// Excludes 0/O and 1/I so a code read aloud or typed by hand isn't ambiguous.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

/** Stored/compared without a separator — callers that display a code (admin
 * table, email) are responsible for formatting it, e.g. inserting a dash. */
function generateCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

/** Normalize user-typed input (case, stray dashes/spaces from a formatted
 * display code) to the canonical form codes are stored/compared in. */
function normalizeCode(rawCode: string): string {
  return rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normalizeEmail(rawEmail: string): string {
  return rawEmail.trim().toLowerCase();
}

export type JoinWaitlistOutcome = "created" | "already-joined";

/** Add an email to the pre-launch waitlist. Idempotent — a repeat submission
 * (double-click, already joined) isn't an error, but is distinguished in the
 * return value so a caller only sends a confirmation email once, on the
 * first join. */
export async function joinWaitlist(email: string): Promise<JoinWaitlistOutcome> {
  try {
    await prisma.waitlistEntry.create({ data: { email } });
    return "created";
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return "already-joined";
    }
    throw error;
  }
}

/** Whether `email` is already on the waiting list. Used by `/waitlist` for a
 * signed-in visitor who has no access yet: it already knows their email, so
 * the page can either offer a one-tap join or tell them they're on the list
 * already, instead of asking for an email and calling `joinWaitlist` blind. */
export async function isOnWaitlist(rawEmail: string): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  const entry = await prisma.waitlistEntry.findUnique({
    where: { email },
    select: { id: true },
  });
  return entry !== null;
}

export async function listWaitlistEntries() {
  return prisma.waitlistEntry.findMany({
    include: { inviteCode: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function listInviteCodes() {
  return prisma.inviteCode.findMany({
    include: { waitlistEntry: true },
    orderBy: { createdAt: "desc" },
  });
}

/** Snapshot counts for the dashboard's waiting-list card — "invited" is
 * every code ever minted (any status), "notInvited" is waitlist entries
 * with no code linked yet. Same definitions the /admin/waitinglist table
 * itself uses, just as counts rather than full rows. */
export async function getWaitlistStats(): Promise<{ invited: number; notInvited: number }> {
  const [invited, notInvited] = await Promise.all([
    prisma.inviteCode.count(),
    prisma.waitlistEntry.count({ where: { inviteCodeId: null } }),
  ]);
  return { invited, notInvited };
}

export async function revokeInviteCode(id: string): Promise<void> {
  await prisma.inviteCode.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
}

export type InviteEmailOptions = {
  expiresAt?: Date | null;
  createdByUserId?: string | null;
  label?: string | null;
};

/** The one invite path — mints a code bound to `email`, upserting a
 * `WaitlistEntry` for it first (so an ad-hoc admin invite and a waitlist
 * "send invite" both land the same person in the same table). Re-inviting an
 * already-invited entry mints and links a *new* code, replacing the old
 * link — the previous code row still exists but is no longer reachable from
 * the entry. */
export async function inviteEmail(
  rawEmail: string,
  { expiresAt = null, createdByUserId = null, label = null }: InviteEmailOptions = {},
): Promise<{ code: string; email: string; entryId: string }> {
  const email = normalizeEmail(rawEmail);
  const entry = await prisma.waitlistEntry.upsert({
    where: { email },
    create: { email },
    update: {},
  });

  const code = generateCode();
  const inviteCode = await prisma.inviteCode.create({
    data: { code, email, expiresAt, label, createdByUserId },
  });
  await prisma.waitlistEntry.update({
    where: { id: entry.id },
    data: { invitedAt: new Date(), inviteCodeId: inviteCode.id },
  });

  return { code, email, entryId: entry.id };
}

export type ResolveInviteCodeResult =
  | { status: "ok"; email: string; expiresAt: Date | null }
  | { status: "invalid" | "revoked" | "expired" | "consumed" };

/** Read-only lookup for the `/invite?code=` page — resolves a code to the
 * email it's bound to (for display) without consuming anything. Consumption
 * happens later, at actual account creation (see `consumeInviteForSignup`). */
export async function resolveInviteCode(rawCode: string): Promise<ResolveInviteCodeResult> {
  const code = normalizeCode(rawCode);
  if (!code) return { status: "invalid" };

  const existing = await prisma.inviteCode.findUnique({ where: { code } });
  if (!existing) return { status: "invalid" };
  if (existing.revokedAt) return { status: "revoked" };
  if (existing.expiresAt && existing.expiresAt < new Date()) return { status: "expired" };
  if (existing.consumedAt) return { status: "consumed" };

  return { status: "ok", email: existing.email, expiresAt: existing.expiresAt };
}

/** Read-only check for the magic-link send path (lib/auth.ts's global
 * `hooks.before`) — lets a request for an uninvited, non-existent email fail
 * fast with a real error instead of showing "check your email" for a link
 * that will always be rejected at click time. Never mutates, so requesting
 * the link repeatedly can't burn the invite early. */
export async function hasActiveInvite(rawEmail: string): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  const existing = await prisma.inviteCode.findFirst({
    where: { email, revokedAt: null, consumedAt: null },
  });
  if (!existing) return false;
  if (existing.expiresAt && existing.expiresAt < new Date()) return false;
  return true;
}

/** True if `email` should be let into the app: either it consumed an invite
 * at signup (an `InviteCode` for it has `consumedAt` set), or an invite for
 * it is active right now. The second branch is what makes this self-healing
 * — a `User` created before any invite existed (see `user.create.before` in
 * `apps/web/lib/auth.ts`) gains access on its very next check the moment an
 * admin invites that same email, with no separate "reactivate" step. Both
 * branches key on `email`, which is indexed — no schema change needed. */
export async function hasAccess(rawEmail: string): Promise<boolean> {
  const email = normalizeEmail(rawEmail);
  const consumed = await prisma.inviteCode.findFirst({
    where: { email, consumedAt: { not: null } },
    select: { id: true },
  });
  if (consumed) return true;
  return hasActiveInvite(email);
}

export type InviteStatusForAdmin =
  | "never-invited"
  | "invited-pending"
  | "consumed"
  | "revoked"
  | "expired";

/** Batched, email-keyed invite status for the `/admin/users` table — there's
 * no FK/relation between `User` and `InviteCode`, so this is an explicit
 * lookup rather than a join. One query regardless of list size. Status is
 * derived from the most recently created code for that email, if any. */
export async function listInviteStatusByEmail(
  emails: string[],
): Promise<Map<string, InviteStatusForAdmin>> {
  const normalized = emails.map(normalizeEmail);
  const codes = await prisma.inviteCode.findMany({
    where: { email: { in: normalized } },
    orderBy: { createdAt: "desc" },
  });

  const latestByEmail = new Map<string, (typeof codes)[number]>();
  for (const code of codes) {
    if (!latestByEmail.has(code.email)) latestByEmail.set(code.email, code);
  }

  const result = new Map<string, InviteStatusForAdmin>();
  for (const email of normalized) {
    const latest = latestByEmail.get(email);
    if (!latest) {
      result.set(email, "never-invited");
    } else if (latest.consumedAt) {
      result.set(email, "consumed");
    } else if (latest.revokedAt) {
      result.set(email, "revoked");
    } else if (latest.expiresAt && latest.expiresAt < new Date()) {
      result.set(email, "expired");
    } else {
      result.set(email, "invited-pending");
    }
  }
  return result;
}

export type ConsumeInviteResult = "ok" | "no-invite" | "expired" | "consumed";

/** Called from `user.create.before` (lib/auth.ts) — the actual enforcement
 * point. Finds the active (unrevoked, unconsumed) invite for `email` and
 * burns it via a compare-and-swap update guarded on `consumedAt: null`, so
 * two concurrent signups for the same email (double-clicked magic link,
 * Google + magic-link racing) can't both succeed — the loser gets back
 * `"consumed"` and its account-creation hook rejects. `consumedByUserId`
 * isn't set here (the User row doesn't exist yet at `before`-hook time) —
 * see `markInviteConsumedBy`, called from `user.create.after`. */
export async function consumeInviteForSignup(rawEmail: string): Promise<ConsumeInviteResult> {
  const email = normalizeEmail(rawEmail);

  const existing = await prisma.inviteCode.findFirst({
    where: { email, revokedAt: null, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!existing) return "no-invite";
  if (existing.expiresAt && existing.expiresAt < new Date()) return "expired";

  const result = await prisma.inviteCode.updateMany({
    where: { id: existing.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return result.count === 1 ? "ok" : "consumed";
}

/** Backfills `consumedByUserId` once the `User` row exists — called from
 * `user.create.after`, right after `consumeInviteForSignup` succeeded in
 * `before`. Matches on `consumedByUserId: null` so it only ever touches the
 * row this exact signup just burned. */
export async function markInviteConsumedBy(rawEmail: string, userId: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  await prisma.inviteCode.updateMany({
    where: { email, consumedByUserId: null, consumedAt: { not: null } },
    data: { consumedByUserId: userId },
  });
}
