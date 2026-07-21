import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getInsight } from "@repo/ai/insights";
import { getEntitlements } from "@repo/billing";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { EffectivenessCard } from "./effectiveness-card";
import { LockedInsightCard } from "./locked-insight-card";
import { PatternsCard } from "./patterns-card";
import { ThemesCard } from "./themes-card";
import { LogoutButton } from "../logout-button";

export const metadata: Metadata = {
	title: "Insights",
};

const WINDOW_DAYS = 90;

export default async function InsightsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	const entitlements = await getEntitlements(user.id);

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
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
								<BreadcrumbLink
									render={<Link href="/dashboard" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Dashboard
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">Insights</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<PageHeader.BreadcrumbAction className="hidden sm:inline-flex">
							<LogoutButton />
						</PageHeader.BreadcrumbAction>
						<PageHeader.BreadcrumbAction>
							<WordMark>Therapy</WordMark>
						</PageHeader.BreadcrumbAction>
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>Deep analytics</PageHeader.Eyebrow>
						<PageHeader.Title>Insights</PageHeader.Title>
						<PageHeader.Description>
							{entitlements.paid
								? "Recurring themes, which techniques actually help, and patterns in how you're feeling over time — computed from your saved sessions and mood check-ins."
								: `Themes, technique effectiveness, and mood patterns, computed by AI from your sessions and check-ins — part of the ${PAID_PLAN_NAME} plan.`}
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-16">
				{entitlements.paid ? (
					<PaidInsights userId={user.id} />
				) : (
					<LockedInsights />
				)}
			</div>
		</div>
	);
}

async function PaidInsights({ userId }: { userId: string }) {
	const [themes, effectiveness, patterns] = await Promise.all([
		getInsight(userId, "themes", WINDOW_DAYS),
		getInsight(userId, "effectiveness", WINDOW_DAYS),
		getInsight(userId, "patterns", WINDOW_DAYS),
	]);

	return (
		<div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
			<ThemesCard result={themes} />
			<EffectivenessCard result={effectiveness} />
			<PatternsCard result={patterns} />
		</div>
	);
}

// Deliberately does not call getInsight (or anything that could reach an
// LLM) for a free user — the locked state is a static preview plus a CTA.
function LockedInsights() {
	return (
		<>
			<section className="flex flex-col gap-4 border-2 border-primary bg-primary/5 p-6 shadow-md sm:p-8">
				<div className="flex flex-col gap-1">
					<h2 className="text-2xl font-semibold">Unlock deep insights</h2>
					<p className="max-w-2xl text-muted-foreground text-balance">
						Upgrade to {PAID_PLAN_NAME} to see recurring themes with an emotional-trajectory
						chart, which techniques line up with a better mood afterward, and weekday/time-of-day
						patterns with recurring triggers and goals.
					</p>
				</div>
				<Button render={<Link href="/pricing" />} nativeButton={false} className="self-start">
					See plans
				</Button>
			</section>

			<div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
				<LockedInsightCard
					title="Themes & emotional trajectory"
					description="Recurring themes from your sessions, plotted against a weekly tone score."
					preview={<LockedThemesPreview />}
				/>
				<LockedInsightCard
					title="Technique effectiveness"
					description="Which techniques line up with a better mood in the 48 hours after."
					preview={<LockedEffectivenessPreview />}
				/>
				<LockedInsightCard
					title="Patterns, triggers & goals"
					description="Weekday/time-of-day mood patterns, plus recurring triggers and goals."
					preview={<LockedPatternsPreview />}
				/>
			</div>
		</>
	);
}

function LockedThemesPreview() {
	return (
		<div className="flex flex-col gap-4">
			<div className="h-32 w-full bg-muted" />
			<div className="flex flex-col gap-2">
				<div className="h-3 w-2/3 bg-muted" />
				<div className="h-3 w-full bg-muted" />
			</div>
		</div>
	);
}

function LockedEffectivenessPreview() {
	return (
		<div className="flex flex-col gap-3">
			{[0, 1, 2].map((i) => (
				<div key={i} className="flex items-center justify-between gap-4">
					<div className="h-3 w-1/2 bg-muted" />
					<div className="h-5 w-14 bg-muted" />
				</div>
			))}
		</div>
	);
}

function LockedPatternsPreview() {
	return (
		<div className="flex items-end gap-2">
			{[40, 65, 30, 80, 55, 20, 45].map((h, i) => (
				<div key={i} className="w-full bg-muted" style={{ height: `${h}px` }} />
			))}
		</div>
	);
}
