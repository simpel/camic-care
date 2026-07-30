import { headers } from "next/headers";
import { getEntitlements } from "@repo/billing";
import { listUnifiedSessions, type UnifiedSessionListItem } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { HeaderNavLinks } from "./header-nav-links";

/** How many recent sessions to preview in the drawer (the full list lives
 * at /you/sessions). */
const RECENTS_LIMIT = 8;

/**
 * Auth-aware header nav, rendered inside each page's
 * `<PageHeader.BreadcrumbActions>`. Fetches the account data server-side
 * (session, entitlements, recent sessions) and hands off to
 * `HeaderNavLinks`, the client half that highlights the current section via
 * `usePathname`.
 */
export async function HeaderNav({ loggedIn }: { loggedIn: boolean }) {
	const account = loggedIn ? await getAccountData() : null;
	return <HeaderNavLinks account={account} />;
}

type AccountData = {
	name: string;
	email: string;
	image: string | null;
	paid: boolean;
	isAdmin: boolean;
	sessions: UnifiedSessionListItem[];
};

/** Fetches the drawer's account-scoped data — cheap enough to redo per page
 * since every page under /you already re-checks the session itself. Returns
 * null if the session turns out to be missing (caller falls back to the
 * logged-out drawer rather than throwing). */
async function getAccountData(): Promise<AccountData | null> {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) return null;

	const user = session.user;
	const entitlements = await getEntitlements(user.id);
	const sessions = entitlements.paid
		? await listUnifiedSessions(user.id, RECENTS_LIMIT)
		: [];

	return {
		name: user.name || user.email,
		email: user.email,
		image: user.image ?? null,
		paid: entitlements.paid,
		isAdmin: isAdminSession(session),
		sessions,
	};
}
