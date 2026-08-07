import { headers } from "next/headers";
import { getEntitlements } from "@repo/billing";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";

export type AccountData = {
	name: string;
	email: string;
	image: string | null;
	isAdmin: boolean;
	creditsBalance: number;
	shareFeedbackData: boolean;
};

/**
 * Fetches the header's account-scoped data (session, admin flag, credits
 * balance) once per request in the root layout, then shared by the
 * `HeaderNavMenu` and `HeaderNavTrigger` client components — they render into
 * separate `SiteHeader` slots (#124: the centered menu vs. the far-right
 * trigger), so they can't be one component sharing this fetch internally.
 */
export async function getHeaderAccountData(loggedIn: boolean): Promise<AccountData | null> {
	if (!loggedIn) return null;

	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) return null;

	const user = session.user;
	const entitlements = await getEntitlements(user.id);
	
	const { resolveProfileId } = await import("@repo/db/queries");
	const { prisma } = await import("@repo/db");
	const profileId = await resolveProfileId(user.id);
	const feedbackPreference = await prisma.feedbackPreference.findUnique({
		where: { profileId }
	});

	return {
		name: user.name || user.email,
		email: user.email,
		image: user.image ?? null,
		isAdmin: isAdminSession(session),
		creditsBalance: entitlements.creditsBalance,
		shareFeedbackData: feedbackPreference?.shareData ?? true,
	};
}
