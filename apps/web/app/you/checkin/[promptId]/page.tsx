import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";

/**
 * Legacy destination for check-in-email score buttons sent before
 * /you/check-in/{id} existed (see app/you/check-in/[id]/page.tsx, which replaced
 * this prompt-keyed route). app/api/checkin-prompts/click/route.ts now
 * redirects straight to /you/check-in/{checkinId} for new clicks; this shim
 * only still matters for already-sent emails carrying the old
 * /you/checkin/{promptId} link shape, and forwards them to the same place.
 */
export default async function LegacyCheckinPromptRedirect({
	params,
}: {
	params: Promise<{ promptId: string }>;
}) {
	const { promptId } = await params;
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}

	// Same IDOR guard as before: a promptId is a plain path segment anyone
	// can type, so this must stand on its own rather than trust the caller.
	const profileId = await resolveProfileId(session.user.id);
	const prompt = await prisma.checkinPrompt.findUnique({ where: { id: promptId } });
	if (!prompt || prompt.profileId !== profileId) {
		notFound();
	}

	redirect(prompt.checkinId ? `/you/check-in/${prompt.checkinId}` : "/you");
}
