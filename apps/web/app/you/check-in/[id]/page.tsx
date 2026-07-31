import { APP_NAME } from "@/lib/app-name";
import { headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { getCheckin } from "@repo/db/queries";
import { MAX_MOOD_RATING, formatTagLabel } from "@repo/db/constants";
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
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { HeaderNav } from "../../../../src/components/header-nav";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { CheckinDetailForm } from "../../../../src/features/check-in/id/checkin-detail-form";
import { SessionOfferCard } from "../../../../src/features/check-in/id/session-offer-card";

export const metadata: Metadata = privatePageMetadata({ title: "Check-in" });

/**
 * One check-in's detail: score, time, tags, and note, keyed directly by
 * MoodCheckin id (unlike the retired /you/checkin/[promptId], which was
 * keyed by the *email prompt* row). Reached from /check-ins' table, and
 * from the check-in-email score buttons via
 * app/api/checkin-prompts/click/route.ts. A session is *offered* below,
 * never entered — see docs/decisions/checkin-vs-session.md. Nothing here
 * calls an LLM.
 */
export default async function CheckinDetailPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}
	const user = session.user;

	// IDOR guard is inside getCheckin itself (scoped to the caller's own
	// profileId), so an id belonging to another user's check-in comes back
	// as null rather than ever being read.
	const checkin = await getCheckin(user.id, id);
	if (!checkin) {
		notFound();
	}

	const [entitlements, vocabulary] = await Promise.all([
		getEntitlements(user.id),
		getCheckinTagVocabulary(user.id),
	]);
	// Read-only here: the vocabulary is refreshed on /you, not on this page.
	const tagVocabulary = entitlements.paid ? (vocabulary?.tags ?? []) : [];

	const dateLabel = checkin.createdAt.toLocaleString(undefined, {
		month: "long",
		day: "numeric",
		year: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});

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
								<BreadcrumbLink
									render={<Link href="/you/check-ins" />}
									className="text-accent-foreground/70 hover:text-accent-foreground"
								>
									Check-ins
								</BreadcrumbLink>
							</BreadcrumbItem>
							<BreadcrumbSeparator className="text-accent-foreground/50" />
							<BreadcrumbItem>
								<BreadcrumbPage className="text-accent-foreground">
									{checkin.rating}/{MAX_MOOD_RATING}
								</BreadcrumbPage>
							</BreadcrumbItem>
						</BreadcrumbList>
					</Breadcrumb>
					<PageHeader.BreadcrumbActions>
						<HeaderNav loggedIn />
					</PageHeader.BreadcrumbActions>
				</PageHeader.Breadcrumb>

				<PageHeader.Body>
					<PageHeader.Main>
						<PageHeader.Eyebrow>Check-in</PageHeader.Eyebrow>
						<PageHeader.Title>
							{checkin.rating}/{MAX_MOOD_RATING}
						</PageHeader.Title>
						<PageHeader.Description>{dateLabel}</PageHeader.Description>
					</PageHeader.Main>
				</PageHeader.Body>
			</PageHeader>

			<div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-16">
				<Card>
					<CardHeader>
						<CardDescription>Logged {dateLabel}</CardDescription>
						<CardTitle className="text-xl">
							{checkin.rating}/{MAX_MOOD_RATING}
						</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-col gap-4">
						{checkin.tags.length > 0 && (
							<div className="flex flex-wrap gap-2">
								{checkin.tags.map((tag) => (
									<Badge key={tag} variant="outline">
										{formatTagLabel(tag)}
									</Badge>
								))}
							</div>
						)}
						<p className="text-muted-foreground text-balance">{checkin.note || "No note added."}</p>
					</CardContent>
				</Card>

				<CheckinDetailForm
					checkinId={checkin.id}
					initialNote={checkin.note ?? ""}
					initialTags={checkin.tags}
					tagVocabulary={tagVocabulary}
				/>

				<SessionOfferCard paid={entitlements.paid} returnPath={`/you/check-in/${id}`} />
			</div>
		</div>
	);
}
