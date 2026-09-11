import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";

/**
 * Resolves a clicked session invite's stored `sessionOpener` for the main
 * thread's greeting at `/you` — the legacy landing for an invite whose
 * pattern matched no technique (see resolveInviteSession below,
 * which is what a normal, technique-matched invite now goes through
 * instead, #108). Kept only as that degrade path — never regenerated
 * here. Returns `null` on any mismatch: no such invite, or one that
 * belongs to a different profile than `userId`'s — the same IDOR guard the
 * click route (apps/web/app/api/session-invites/click/route.ts) applies,
 * repeated here since the ?invite= query param survives the redirect and
 * is just as attacker-controlled as it was there. `/you` falls back to
 * `getOpening(userId)` whenever this returns `null`, so a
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

export type InviteSessionStart = {
	opener: string;
	techniqueId: string;
	techniqueName: string;
	/** The technique's slug, stored on the main thread's start row so
	 * reopening this session from there can look its facets up
	 * (`SessionStartNoticeInput.techniqueSlug`). */
	techniqueSlug: string;
};

/**
 * Resolves a clicked session invite into what's needed to open straight
 * into its pattern-suggested technique's session (#108, the click route's
 * primary path): the stored opener plus the technique the session-invites
 * cron matched the pattern to. Same IDOR guard as resolveInviteOpener.
 * Returns `null` when the invite doesn't resolve *or* has no matched
 * technique (`SessionInvite.techniqueId` is null — a pattern that found no
 * close-enough technique match) — either way the click route falls back to
 * the old main-thread ?invite= landing via resolveInviteOpener instead.
 */
export async function resolveInviteSession(userId: string, inviteId: string): Promise<InviteSessionStart | null> {
	const profileId = await resolveProfileId(userId);
	const invite = await prisma.sessionInvite.findUnique({
		where: { id: inviteId },
		select: {
			profileId: true,
			sessionOpener: true,
			technique: { select: { id: true, slug: true, name: true } },
		},
	});
	if (!invite || invite.profileId !== profileId || !invite.technique) return null;
	return {
		opener: invite.sessionOpener,
		techniqueId: invite.technique.id,
		techniqueName: invite.technique.name,
		techniqueSlug: invite.technique.slug,
	};
}
