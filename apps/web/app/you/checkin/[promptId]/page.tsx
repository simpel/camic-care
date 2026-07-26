import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { prisma } from "@repo/db";
import { resolveProfileId } from "@repo/db/queries";
import { MAX_MOOD_RATING } from "@repo/db/constants";
import { getEntitlements } from "@repo/billing";
import { getCheckinTagVocabulary } from "@repo/ai/insights";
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
import { HeaderNav } from "../../../header-nav";
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { CheckinDetailForm } from "./checkin-detail-form";
import { SessionOfferCard } from "./session-offer-card";

export const metadata: Metadata = {
	title: "Check-in",
};

/**
 * The confirm page every score button (in the app and in the weekly-checkin
 * email) lands on — see app/api/checkin-prompts/click/route.ts and
 * docs/decisions/checkin-vs-session.md. The score is already saved by the
 * time this renders; this page only confirms it, offers an optional
 * note/tags edit, and *offers* (never enters) a session below. Nothing here
 * calls an LLM.
 */
export default async function CheckinDetailPage({
	params,
}: {
	params: Promise<{ promptId: string }>;
}) {
	const { promptId } = await params;
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	// IDOR guard, re-checked here rather than trusted from the click route:
	// a promptId is a plain path segment anyone can type, so this page must
	// stand on its own — never assume a caller only ever arrives via a
	// verified email link.
	const profileId = await resolveProfileId(user.id);
	const prompt = await prisma.checkinPrompt.findUnique({
		where: { id: promptId },
		include: { checkin: true },
	});
	if (!prompt || prompt.profileId !== profileId) {
		notFound();
	}

	const [entitlements, vocabulary] = await Promise.all([
		getEntitlements(user.id),
		getCheckinTagVocabulary(user.id),
	]);
	// Read-only here: the vocabulary is refreshed on /you, not on a page the
	// user lands on from an email and leaves again.
	const tagVocabulary = entitlements.paid ? (vocabulary?.tags ?? []) : [];

	const scoreLabel = prompt.score !== null ? `${prompt.score}/${MAX_MOOD_RATING}` : "recorded";

	return (
		<div className="flex flex-col">
			<PageHeader>
				<PageHeader.Breadcrumb>
					<PageHeader.Brand>
						<Link href="/you"><WordMark>Therapy</WordMark></Link>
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
								<BreadcrumbLink
									render={<Link href="/you" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									You
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">Check-in</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Title>Logged — {scoreLabel}</PageHeader.Title>
						<PageHeader.Description>
							That&rsquo;s saved, nothing else needed. Add a note or tags below if you want to.
						</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-16">
				{/* Defensive only: post-click, checkinId/checkin are always set
				    together with score. Render without the form rather than crash
				    if a row somehow reaches here without one. */}
				{prompt.checkinId && prompt.checkin ? (
					<CheckinDetailForm
						checkinId={prompt.checkin.id}
						initialNote={prompt.checkin.note ?? ""}
						initialTags={prompt.checkin.tags}
						tagVocabulary={tagVocabulary}
					/>
				) : null}

				<SessionOfferCard paid={entitlements.paid} />
			</div>
		</div>
	);
}
