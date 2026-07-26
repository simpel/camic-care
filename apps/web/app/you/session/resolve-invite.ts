import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";

/**
 * Resolves a clicked session invite's stored `sessionOpener` for the /you
 * /session page — the LLM-written (or deterministic-fallback) opening line
 * generated once by the session-invites cron
 * (apps/web/app/api/cron/session-invites/route.tsx), never regenerated
 * here. Returns `null` on any mismatch: no such invite, or one that
 * belongs to a different profile than `userId`'s — the same IDOR guard the
 * click route (apps/web/app/api/session-invites/click/route.ts) applies,
 * repeated here since the ?invite= query param survives the redirect and
 * is just as attacker-controlled as it was there. `PaidChat` falls back to
 * `getOpeningInsightsLines(userId)` whenever this returns `null`, so a
 * bad/foreign id degrades to the normal greeting rather than an error.
 */
export async function resolveInviteOpener(userId: string, inviteId: string): Promise<string | null> {
	const profileId = await resolveProfileId(userId);
	const invite = await prisma.sessionInvite.findUnique({
		where: { id: inviteId },
		select: { profileId: true, sessionOpener: true },
	});
	if (!invite || invite.profileId !== profileId) return null;
	return invite.sessionOpener;
}
