import { APP_NAME } from "@/lib/app-name";
import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getEntitlements } from "@repo/billing";
import { getTodaysCheckin } from "@repo/db/queries";
import { getCheckinTagVocabulary, refreshCheckinTagVocabulary } from "@repo/ai/insights";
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
import { HeaderNav } from "../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { greetingForHour } from "@/lib/greeting";
import { CheckinWidget } from "../../src/features/you/checkin-widget";
import { CheckinsLeadIn } from "../../src/features/you/checkins-lead-in";
import { MoodNowPanel } from "../../src/features/you/mood-now-panel";
import { SessionLeadIn } from "../../src/features/you/session-lead-in";
import { UpgradeButton } from "../../src/components/upgrade-button";

export default async function YouPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;
	const firstName = (user.name || user.email).split(" ")[0] ?? user.email;
	const greeting = greetingForHour(new Date().getHours());

	// Read in parallel: the widget renders server-derived state (so a reload or
	// a check-in logged from Claude shows the same thing), and both actions it
	// calls revalidate this path, which re-runs this read.
	const [entitlements, todaysCheckin, tagVocabulary] = await Promise.all([
		getEntitlements(user.id),
		getTodaysCheckin(user.id),
		getCheckinTagVocabulary(user.id),
	]);

	// Tag chips come from this user's own generated vocabulary; free users get
	// none rather than a generic list (checkinTags is paid — see FEATURE_TIER).
	const tags = entitlements.paid ? (tagVocabulary?.tags ?? []) : [];

	// Regenerate off the render path: this page never waits on a model to draw
	// its chips. Whatever is cached renders now, a refresh runs after the
	// response, and the next visit picks it up. Gated on canUseLlm so an
	// out-of-tokens user doesn't queue a call that can only throw, and errors
	// are swallowed — a missing vocabulary degrades to "no chips", never a
	// failed page render.
	if (entitlements.paid && entitlements.canUseLlm) {
		after(async () => {
			try {
				await refreshCheckinTagVocabulary(user.id);
			} catch (err) {
				console.error(`[you] check-in tag vocabulary refresh failed for ${user.id}`, err);
			}
		});
	}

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
								<BreadcrumbPage className="text-accent-foreground">You</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>{greeting}</PageHeader.Eyebrow>
						<PageHeader.Title>Hi, {firstName}</PageHeader.Title>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-16 px-4 py-16">
				{/* /you is the entry point into the two paid-driving surfaces —
				    sessions and check-ins — not a page about either one in full:
				    that's what /you/sessions and /check-ins are for. Paid users
				    see the insights read-out first ("this is how you feel at the
				    moment"); everyone gets a lead-in to start a session and a
				    lead-in to their check-in history, with an upgrade trigger on
				    every paid-only block. */}
				<MoodNowPanel userId={user.id} paid={entitlements.paid} />

				<CheckinWidget
					todaysCheckin={
						todaysCheckin
							? {
									id: todaysCheckin.id,
									rating: todaysCheckin.rating,
									note: todaysCheckin.note ?? "",
									tags: todaysCheckin.tags,
								}
							: null
					}
					tags={tags}
					paid={entitlements.paid}
					upgradeButton={<UpgradeButton returnPath="/you" className="self-start" />}
				/>

				<SessionLeadIn userId={user.id} paid={entitlements.paid} />

				<CheckinsLeadIn userId={user.id} />
			</div>
		</div>
	);
}
