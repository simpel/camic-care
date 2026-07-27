import { randomInt } from "node:crypto";
import { Prisma, prisma } from "../index";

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
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return "already-joined";
    }
    throw error;
  }
}

export async function listWaitlistEntries() {
  return prisma.waitlistEntry.findMany({
    include: { inviteCode: true },
    orderBy: { createdAt: "desc" },
  });
}

export type CreateInviteCodesInput = {
  count: number;
  maxUses?: number;
  expiresAt?: Date | null;
  label?: string | null;
  createdByUserId?: string | null;
};

/** Bulk-generate `count` standalone invite codes (not tied to a waitlist
 * entry) — e.g. for handing out via another channel. */
export async function createInviteCodes({
  count,
  maxUses = 1,
  expiresAt = null,
  label = null,
  createdByUserId = null,
}: CreateInviteCodesInput) {
  const codes = Array.from({ length: count }, generateCode);
  await prisma.inviteCode.createMany({
    data: codes.map((code) => ({ code, maxUses, expiresAt, label, createdByUserId })),
  });
  return prisma.inviteCode.findMany({
    where: { code: { in: codes } },
    orderBy: { createdAt: "desc" },
  });
}

export async function listInviteCodes() {
  return prisma.inviteCode.findMany({
    include: { waitlistEntry: true },
    orderBy: { createdAt: "desc" },
  });
}

export async function revokeInviteCode(id: string): Promise<void> {
  await prisma.inviteCode.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
}

export type InviteWaitlistEntryOptions = {
  maxUses?: number;
  expiresAt?: Date | null;
  createdByUserId?: string | null;
};

/** Mint a single-use code for one waitlist signup and link it to their entry
 * (stamps `invitedAt`), so the admin UI can then email it. Idempotent per
 * entry only in the sense that calling it again mints and links a *new*
 * code, replacing the link — callers should guard against re-inviting an
 * already-invited entry if that's not desired. */
export async function inviteWaitlistEntry(
  entryId: string,
  { maxUses = 1, expiresAt = null, createdByUserId = null }: InviteWaitlistEntryOptions = {},
): Promise<{ code: string; email: string }> {
  const entry = await prisma.waitlistEntry.findUnique({ where: { id: entryId } });
  if (!entry) {
    throw new Error(`inviteWaitlistEntry: no waitlist entry "${entryId}"`);
  }

  const code = generateCode();
  const inviteCode = await prisma.inviteCode.create({
    data: { code, maxUses, expiresAt, createdByUserId },
  });
  await prisma.waitlistEntry.update({
    where: { id: entryId },
    data: { invitedAt: new Date(), inviteCodeId: inviteCode.id },
  });

  return { code, email: entry.email };
}

export type RedeemInviteCodeResult = "ok" | "invalid" | "revoked" | "expired" | "exhausted";

/** Validate and consume one use of an invite code. Uses a compare-and-swap
 * update (rather than a raw SQL `useCount < maxUses` comparison) to avoid a
 * double-redemption race between two concurrent requests for the same code;
 * a lost race just retries against the freshly-read row. */
export async function redeemInviteCode(rawCode: string): Promise<RedeemInviteCodeResult> {
  const code = normalizeCode(rawCode);
  if (!code) return "invalid";

  for (let attempt = 0; attempt < 3; attempt++) {
    const existing = await prisma.inviteCode.findUnique({ where: { code } });
    if (!existing) return "invalid";
    if (existing.revokedAt) return "revoked";
    if (existing.expiresAt && existing.expiresAt < new Date()) return "expired";
    if (existing.useCount >= existing.maxUses) return "exhausted";

    const result = await prisma.inviteCode.updateMany({
      where: { id: existing.id, useCount: existing.useCount },
      data: { useCount: { increment: 1 } },
    });
    if (result.count === 1) return "ok";
  }
  return "exhausted";
}
