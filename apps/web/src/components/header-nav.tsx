import { headers } from "next/headers";
import { listUnifiedSessions, type UnifiedSessionListItem } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";

/** How many recent sessions to preview in the drawer (the full list is
 * available via the chat's sessions_list tool). */
const RECENTS_LIMIT = 8;

export type AccountData = {
	name: string;
	email: string;
	image: string | null;
	isAdmin: boolean;
	sessions: UnifiedSessionListItem[];
};

/**
 * Fetches the header's account-scoped data (session, admin flag, recent
 * sessions) once per request in the root layout, then shared by the
 * `HeaderNavMenu` and `HeaderNavTrigger` client components — they render
 * into separate `SiteHeader` slots (#124: the centered menu vs. the far-right
 * trigger), so they can't be one component sharing this fetch internally.
 */
export async function getHeaderAccountData(loggedIn: boolean): Promise<AccountData | null> {
	if (!loggedIn) return null;

	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) return null;

	const user = session.user;
	// Session history is available to every user now (no free/paid feature
	// split, see #113).
	const sessions = await listUnifiedSessions(user.id, RECENTS_LIMIT);

	return {
		name: user.name || user.email,
		email: user.email,
		image: user.image ?? null,
		isAdmin: isAdminSession(session),
		sessions,
	};
}
