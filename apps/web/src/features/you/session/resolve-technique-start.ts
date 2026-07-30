import { prisma } from "@repo/db";

export type TechniqueStart = {
	name: string;
	slug: string;
	opener: string;
	starterInput: string;
};

/**
 * Resolves the /you/session `?technique=` query param (set by the "Start
 * session" button on /techniques/[slug]) into an opening line plus a
 * prefilled, editable first message — so the click leads straight into that
 * technique instead of a generic greeting. Reads the technique directly
 * rather than through @repo/db/queries's getTechnique: that query
 * increments usageCount and logs a TechniqueUsage row, side effects meant
 * for when the *model* actually looks the technique up mid-conversation
 * (the techniques_get tool), not for building this page's static opener.
 * Returns null on an unknown slug so a stale or mistyped link degrades to
 * the normal greeting rather than an error (same shape as
 * resolveInviteOpener).
 *
 * The opener and prefilled input are plain UI copy only — per
 * ChatClient/route.ts, only the newest message a user actually sends is
 * ever passed to the model, so naming the technique in the prefilled input
 * (which the user still sends themselves) is what gets the model to reach
 * for techniques_search/techniques_get, not the static opening bubble.
 */
export async function resolveTechniqueStart(slug: string): Promise<TechniqueStart | null> {
	const technique = await prisma.technique.findUnique({
		where: { slug },
		select: { name: true, slug: true, tagline: true, bestForSummary: true },
	});
	if (!technique) return null;

	const lead = technique.tagline || technique.bestForSummary;
	const opener = lead
		? `Let's work through **${technique.name}** together — ${lead}`
		: `Let's work through **${technique.name}** together.`;

	return {
		name: technique.name,
		slug: technique.slug,
		opener,
		starterInput: `I'd like to try the ${technique.name} technique.`,
	};
}
