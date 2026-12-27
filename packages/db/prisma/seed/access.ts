import { createHash } from "node:crypto";
import { prisma } from "../../src/index";

/**
 * Invite state for seeded accounts.
 *
 * Access to the app is *not* a flag on `User` — `hasAccess` (src/queries/
 * invites.ts) derives it from `InviteCode` rows, so a `User` with no invite
 * is a signed-up-but-blocked account no matter what else it has. Seeded dev
 * users bypass Better Auth's `user.create.before` hook (the one place a real
 * signup consumes its invite), so nothing was ever going to write those rows
 * for them: every seeded account used to land on `/waitlist` on its first
 * page load, which made the whole seeded dataset unreachable from the app it
 * was seeded for.
 *
 * Same alphabet the real generator uses (0/O and 1/I excluded) so a seeded
 * code is indistinguishable in shape from a minted one.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

/** Deterministic per-email code — a reseed reproduces the same code instead
 * of minting a second one for an account that already has access. */
function seededCode(email: string): string {
  const digest = createHash("sha256").update(email).digest();
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    // sha256 always yields 32 bytes and CODE_LENGTH is 8, so this index is
    // always in range. `charAt` rather than `[]` because it returns `string`
    // instead of `string | undefined`, so neither lookup needs an assertion.
    const byte = digest[i] ?? 0;
    code += CODE_ALPHABET.charAt(byte % CODE_ALPHABET.length);
  }
  return code;
}

/**
 * Give a seeded `User` the invite state a real signup ends up with: a
 * consumed `InviteCode` bound to its email, plus the `WaitlistEntry` linking
 * to it so `/admin/waitinglist` shows the account as invited rather than
 * missing from the list entirely.
 *
 * Keyed on a deterministic id (`invite-{userId}`) rather than a generated
 * `cuid()`, so a reseed updates this account's own invite instead of stacking
 * another code per run. Also self-repairing: revoking a dev user's code from
 * `/admin/waitinglist` to test the blocked path is undone by the next reseed.
 */
export async function grantSeededAccess(userId: string, email: string): Promise<void> {
  const id = `invite-${userId}`;
  const consumed = {
    email,
    consumedAt: new Date(),
    consumedByUserId: userId,
    revokedAt: null,
    expiresAt: null,
  };

  const invite = await prisma.inviteCode.upsert({
    where: { id },
    create: { id, code: seededCode(email), label: "Seeded account", ...consumed },
    update: consumed,
  });

  await prisma.waitlistEntry.upsert({
    where: { email },
    create: { email, invitedAt: invite.consumedAt, inviteCodeId: invite.id },
    update: { invitedAt: invite.consumedAt, inviteCodeId: invite.id },
  });
}

/**
 * The other half of the waiting list: an entry an admin has already invited,
 * whose invite is still sitting unconsumed because nobody has signed up with
 * it yet. Distinct from `grantSeededAccess` in that there's no `User` behind
 * it — this is the "invite sent, waiting on them" row, which
 * `/admin/waitinglist` and `getWaitlistStats` otherwise had no seeded example
 * of.
 */
export async function seedPendingInvite(email: string, joinedAt: Date): Promise<void> {
  const id = `invite-waitlist-${email}`;
  const invite = await prisma.inviteCode.upsert({
    where: { id },
    create: { id, code: seededCode(email), email, label: "Seeded waiting list invite" },
    update: { email, revokedAt: null, expiresAt: null },
  });

  await prisma.waitlistEntry.upsert({
    where: { email },
    create: { email, createdAt: joinedAt, invitedAt: invite.createdAt, inviteCodeId: invite.id },
    update: { invitedAt: invite.createdAt, inviteCodeId: invite.id },
  });
}
