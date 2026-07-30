import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getCheckinStreak, listRecentCheckins, MAX_CHECKINS_LIST_LIMIT } from "@repo/db/queries";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { CheckinsChart } from "../../../src/features/you/checkins-chart";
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
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>{APP_NAME}</WordMark></Link>
					</PageHeader.Brand>
					<Breadcrumb>
						<BreadcrumbList>
							<BreadcrumbItem>
								<BreadcrumbLink
									render={<Link href="/" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Home
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">Check-ins</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>Your data</PageHeader.Eyebrow>
						<PageHeader.Title>Check-ins</PageHeader.Title>
						<PageHeader.Description>{description}</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-16">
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
