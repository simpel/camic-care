import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { isAdminSession } from "@/lib/require-admin";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { parseStatsPeriod, STATS_PERIOD_COOKIE } from "@/lib/stats-period";
import { StatsPeriodSelector } from "@/src/components/stats-period-selector";

import { AdminNav } from "@/src/components/admin-nav";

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
			<div className="mx-auto flex w-full flex-col container-standard lg:grid lg:grid-cols-[240px_minmax(0,1fr)] gap-8 px-4 pb-16 pt-20">
				<aside className="hidden lg:block w-full sticky top-24 self-start">
					<AdminNav variant="desktop" />
				</aside>

				<aside className="block lg:hidden w-full mb-8">
					<AdminNav variant="mobile" />
				</aside>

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
