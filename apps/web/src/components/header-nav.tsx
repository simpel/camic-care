import { getEntitlements } from "@repo/billing";
import { prisma } from "@repo/db";
import { getCachedSession } from "@/lib/auth";
import { getCachedProfileId } from "@/lib/profile";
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

	const session = await getCachedSession();
	if (!session) return null;

	const user = session.user;

	// The credit balance and the feedback-sharing preference are unrelated
	// reads, so they run together rather than one behind the other — this sits
	// in the root layout, so its latency is on the critical path of every page.
	// `getCachedProfileId` is request-memoized, so the profile lookup inside
	// this branch is usually already resolved by the page's own access gate.
	const [entitlements, feedbackPreference] = await Promise.all([
		getEntitlements(user.id),
		getCachedProfileId(user.id).then((profileId) =>
			prisma.feedbackPreference.findUnique({ where: { profileId } }),
		),
	]);

	return {
		name: user.name || user.email,
		email: user.email,
		image: user.image ?? null,
		isAdmin: isAdminSession(session),
		creditsBalance: entitlements.creditsBalance,
		shareFeedbackData: feedbackPreference?.shareData ?? true,
	};
}
