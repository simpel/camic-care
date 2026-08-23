import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";

/**
 * Shared lookup behind both `/sessions/[slug]`'s hard-load fallback and the
 * `(...)sessions/[slug]` intercepted modal — same IDOR-scoped query either
 * way (see the page's own comment), factored out so the two routes can't
 * drift on it.
 */
export type ResolvedSession =
	| { kind: "thread"; thread: NonNullable<Awaited<ReturnType<typeof loadThread>>> }
	| { kind: "summary"; summary: NonNullable<Awaited<ReturnType<typeof loadSummary>>> }
	| { kind: "not_found" };

async function loadThread(profileId: string, slug: string) {
	return prisma.chatThread.findFirst({
		where: { profileId, OR: [{ slug }, { id: slug }] },
		include: {
			messages: { orderBy: { createdAt: "asc" } },
			// The same facets the live session sheet gets handed at start
			// (`SessionTechniqueSummary`) — a session reached by its permalink
			// shows the same header chips and technique strip as one opened
			// from a card, rather than a bare name.
			technique: {
				select: {
					slug: true,
					name: true,
					tagline: true,
					bestForSummary: true,
					school: { select: { name: true } },
					area: { select: { name: true } },
					durationMinutesMin: true,
					durationMinutesMax: true,
					effort: true,
					modality: true,
				},
			},
		},
	});
}

async function loadSummary(profileId: string, slug: string) {
	return prisma.conversationSummary.findFirst({
		where: { profileId, OR: [{ slug }, { id: slug }] },
	});
}

export async function resolveSessionOrSummary(userId: string, slug: string): Promise<ResolvedSession> {
	const profileId = await resolveProfileId(userId);
	const thread = await loadThread(profileId, slug);
	if (thread) return { kind: "thread", thread };
	const summary = await loadSummary(profileId, slug);
	if (summary) return { kind: "summary", summary };
	return { kind: "not_found" };
}
