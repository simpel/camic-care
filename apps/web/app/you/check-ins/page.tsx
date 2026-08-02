import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getCheckinStreak, listRecentCheckins, MAX_CHECKINS_LIST_LIMIT } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { CheckinsChart } from "@repo/ui/chat-cards/checkins-chart";
import { Heading } from "@repo/ui/components/heading";
import { CheckinsTable } from "../../../src/features/check-ins/checkins-table";

export const metadata: Metadata = privatePageMetadata({ title: "Check-ins" });

/**
 * The full check-in history: a chart of the whole fetched window above a
 * sortable table, one row per check-in, linking to /you/check-in/{id}. Reading
 * your own check-ins is free (see docs/decisions/checkin-vs-session.md —
 * check-ins are the product's free habit loop), so this page has no paid
 * gate, unlike /you/sessions or /you/insights.
 */
export default async function CheckinsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const [streak, checkins] = await Promise.all([
		getCheckinStreak(user.id),
		listRecentCheckins(user.id, MAX_CHECKINS_LIST_LIMIT),
	]);

	const description =
		checkins.length === 0
			? "Log your first check-in from your dashboard to start your history."
			: `${checkins.length} check-in${checkins.length === 1 ? "" : "s"}${
					streak.current > 0 ? ` · ${streak.current}-day streak` : ""
				}.`;

	return (
		<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-8">
			<BackRow label="Check-ins" />
			<p className="text-sm text-muted-foreground">{description}</p>

			<div className="flex flex-col gap-10">
				{checkins.length === 0 ? (
					<section className="flex flex-col items-start gap-4">
						<Heading>Nothing here yet</Heading>
						<p className="max-w-md text-lg text-muted-foreground text-balance">
							Log a check-in from your dashboard and it&rsquo;ll show up here.
						</p>
						<Link href="/you" className="text-sm font-medium underline">
							Go to your check-in
						</Link>
					</section>
				) : (
					<>
						{checkins.length >= 2 && (
							<section className="flex flex-col gap-2 border-2 border-border p-6">
								<span className="text-sm font-medium text-muted-foreground">History</span>
								<CheckinsChart
									data={[...checkins].reverse().map((c) => ({
										id: c.id,
										date: c.createdAt.toISOString(),
										rating: c.rating,
										note: c.note,
									}))}
								/>
							</section>
						)}
						<CheckinsTable
							data={checkins.map((c) => ({
								id: c.id,
								rating: c.rating,
								note: c.note,
								tags: c.tags,
								createdAt: c.createdAt.toISOString(),
							}))}
						/>
					</>
				)}
			</div>
		</div>
	);
}
