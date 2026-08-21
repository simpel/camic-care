import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { parseStatsPeriod, STATS_PERIOD_COOKIE } from "@/lib/stats-period";
import { StatsPeriodSelector } from "@/src/components/stats-period-selector";

// Applies to every /admin page — internal CMS, never indexed.
export const metadata: Metadata = {
	...privatePageMetadata({ title: "Admin" }),
	title: { template: "%s | Camic Health", default: "Admin | Camic Health" },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });

	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	if (!isAdminSession(session)) {
		redirect("/");
	}

	const cookieStore = await cookies();
	const period = parseStatsPeriod(cookieStore.get(STATS_PERIOD_COOKIE)?.value);

	return (
		<>
			{/* No admin nav of its own at any breakpoint. From `lg` up the site
			    header carries the Admin panel; below `lg` the header nav is hidden
			    and the avatar menu's Admin submenu is the way in. A third copy in
			    the page body was either a duplicate of one of those or a second
			    thing to keep in step with them. */}
			<div className="mx-auto flex w-full flex-col container-standard px-4 pb-16 pt-20">
				<main className="flex w-full min-w-0 flex-col gap-6">
					{children}
				</main>
			</div>

			<div className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center">
				<div className="pointer-events-auto rounded-full bg-background shadow-lg">
					<StatsPeriodSelector value={period} />
				</div>
			</div>
		</>
	);
}
