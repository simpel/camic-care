import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";

export type AccountData = {
	name: string;
	email: string;
	image: string | null;
	isAdmin: boolean;
};

/**
 * Fetches the header's account-scoped data (session, admin flag) once per
 * request in the root layout, then shared by the `HeaderNavMenu` and
 * `HeaderNavTrigger` client components — they render into separate
 * `SiteHeader` slots (#124: the centered menu vs. the far-right trigger), so
 * they can't be one component sharing this fetch internally.
 */
export async function getHeaderAccountData(loggedIn: boolean): Promise<AccountData | null> {
	if (!loggedIn) return null;

	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) return null;

	const user = session.user;

	return {
		name: user.name || user.email,
		email: user.email,
		image: user.image ?? null,
		isAdmin: isAdminSession(session),
	};
}
