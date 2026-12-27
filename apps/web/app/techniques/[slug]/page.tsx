import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma, type RelationKind } from "@repo/db";
import {
	getSessionInvite,
	getTechniqueImage,
	getTechniqueImagesBySlug,
	listPracticeSessions,
	summarizePractice,
	type PracticeSessionListItem,
} from "@repo/db/queries";
import { shortDate } from "@repo/ui/chat-cards";
import { Heading } from "@repo/ui/components/heading";
import { StatTile } from "@repo/ui/components/stat-tile";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Card, CardContent } from "@repo/ui/shadcn/components/ui/card";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER } from "@/lib/redirect";
import { requireAppAccess } from "@/lib/require-app-access";
import { SessionTechniqueChips } from "@/src/features/sessions/session-technique";
import { StartSessionButton } from "@/src/features/techniques/start-session-button";
import { TechniqueMiniCard } from "@/src/features/techniques/technique-mini-card";
import { TechniqueThumbnail } from "@/src/features/techniques/technique-thumbnail";

export const metadata: Metadata = privatePageMetadata({ title: "Technique" });

/** Why one technique leads to another, in the order worth reading them. */
const RELATIONS: Record<RelationKind, { order: number; label: string }> = {
	prerequisite_of: { order: 0, label: "Good to do first" },
	follows: { order: 1, label: "Good next step" },
	de_escalates_to: { order: 2, label: "Something gentler" },
	escalates_to: { order: 3, label: "When it's more intense" },
	alternative_to: { order: 4, label: "Another way in" },
};
const MAX_RELATED = 4;

/** One technique for the person using it: start a session, see how earlier ones
 * went, and what to try next. The public write-up is `/library/techniques`. */
export default async function TechniquePage({
	params,
	searchParams,
}: {
	params: Promise<{ slug: string }>;
	searchParams: Promise<{ invite?: string }>;
}) {
	const [{ slug }, { invite: inviteId }, h] = await Promise.all([params, searchParams, headers()]);
	const { user } = await requireAppAccess(h.get(PATHNAME_HEADER));

	const technique = await prisma.technique.findUnique({
		where: { slug },
		include: {
			school: true,
			area: true,
			relationsFrom: { include: { to: { include: { school: true, area: true } } } },
		},
	});
	if (!technique) notFound();

	const [sessions, invite, image, images] = await Promise.all([
		listPracticeSessions(user.id, { techniqueId: technique.id }),
		inviteId ? getSessionInvite(user.id, inviteId) : null,
		getTechniqueImage(slug),
		getTechniqueImagesBySlug(),
	]);
	const invited = invite?.technique?.id === technique.id ? invite : null;
	const open = sessions.find((s) => s.status === "in_progress");
	const stats = summarizePractice(sessions);

	// One technique can be related in two ways; the first reason is enough.
	const related = [
		...new Map(
			[...technique.relationsFrom]
				.sort((a, b) => RELATIONS[b.kind].order - RELATIONS[a.kind].order)
				.map((relation) => [relation.toId, relation])
		).values(),
	]
		.reverse()
		.slice(0, MAX_RELATED);

	return (
		<div className="flex flex-col gap-12 pb-28">
			<div className="mx-auto flex w-full max-w-prose flex-col items-start gap-4 px-4 pt-20">
				<Link
					href="/techniques"
					className="font-heading text-lg text-muted-foreground hover:underline"
				>
					Techniques
				</Link>
				<Heading as="h1" size="h2">
					{technique.name}
				</Heading>
				<p className="text-xl text-balance text-muted-foreground">
					{technique.tagline ?? technique.description}
				</p>
				<SessionTechniqueChips
					technique={{
						slug,
						name: technique.name,
						tagline: technique.tagline,
						bestForSummary: technique.bestForSummary,
						school: technique.school.name,
						area: technique.area.name,
						durationMinutesMin: technique.durationMinutesMin,
						durationMinutesMax: technique.durationMinutesMax,
						effort: technique.effort,
						modality: technique.modality,
					}}
				/>
				{invited && (
					<Card className="w-full">
						<CardContent className="flex flex-col gap-1">
							<p className="text-sm text-muted-foreground">Why we thought of you</p>
							<p>{invited.reason}</p>
						</CardContent>
					</Card>
				)}
				<div className="flex flex-wrap gap-2 pt-2">
					<StartSessionButton
						techniqueSlug={slug}
						inviteId={invited?.id}
						label={open ? "Continue session" : "Start session"}
						note={open && `Started ${shortDate(open.startedAt.toISOString())}`}
					/>
					{open && (
						<StartSessionButton
							techniqueSlug={slug}
							inviteId={invited?.id}
							label="Start over"
							variant="outline"
							fresh
						/>
					)}
				</div>
			</div>

			{image && (
				<div className="mx-auto w-full max-w-2xl px-4">
					<TechniqueThumbnail title={technique.name} image={image} />
				</div>
			)}

			<div className="mx-auto flex w-full max-w-prose flex-col gap-12 px-4">
				<section className="flex flex-col gap-4">
					<Heading size="h3">Your sessions</Heading>
					{sessions.length === 0 ? (
						<p className="text-muted-foreground">
							None yet. Once you&rsquo;ve done one, its summary and how you felt before and after
							show up here.
						</p>
					) : (
						<>
							<div className="flex flex-wrap gap-x-10 gap-y-4">
								<StatTile label="Finished" value={stats.completed} />
								{stats.averageBefore !== null && stats.averageAfter !== null && (
									<>
										<StatTile label="Average before" value={stats.averageBefore} format={ONE_DECIMAL} />
										<StatTile label="Average after" value={stats.averageAfter} format={ONE_DECIMAL} />
									</>
								)}
							</div>
							{stats.rated > 0 && (
								<p className="text-sm text-muted-foreground">
									How strong the feeling was, 0 to 10, across {stats.rated}{" "}
									{stats.rated === 1 ? "session" : "sessions"} rated at both ends.
								</p>
							)}
							<ul className="flex flex-col gap-2">
								{sessions.map((session) => (
									<li key={session.id}>
										<SessionRow session={session} />
									</li>
								))}
							</ul>
						</>
					)}
				</section>

				{technique.bestForSummary && (
					<Fact heading="Good for">{technique.bestForSummary}</Fact>
				)}
				{technique.benefitSummary && (
					<Fact heading="Why it works">{technique.benefitSummary}</Fact>
				)}
				{technique.safetyNote && (
					<Fact heading="Not the right fit if…">{technique.safetyNote}</Fact>
				)}
				<Button
					variant="outline"
					className="self-start"
					render={<Link href={`/library/techniques/${slug}`} />}
					nativeButton={false}
				>
					Read the full guide
				</Button>
			</div>

			{related.length > 0 && (
				<section className="mx-auto flex w-full container-standard flex-col gap-6 px-4">
					<Heading size="h3">What to try next</Heading>
					<div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
						{related.map(({ kind, to }) => (
							<TechniqueMiniCard
								key={to.id}
								technique={to}
								image={images.get(to.slug)}
								href={`/techniques/${to.slug}`}
								note={RELATIONS[kind].label}
							/>
						))}
					</div>
				</section>
			)}
		</div>
	);
}

const ONE_DECIMAL = { maximumFractionDigits: 1 } as const;

function Fact({ heading, children }: { heading: string; children: React.ReactNode }) {
	return (
		<section className="flex flex-col gap-3">
			<Heading size="h3">{heading}</Heading>
			<p className="text-lg leading-relaxed text-muted-foreground">{children}</p>
		</section>
	);
}

function SessionRow({ session }: { session: PracticeSessionListItem }) {
	const before = session.pre?.distress;
	const after = session.post?.distress;
	return (
		<Link
			href={`/sessions/${session.id}`}
			className="flex flex-col gap-1.5 rounded-lg border-2 border-border p-4 transition-colors hover:bg-accent/60"
		>
			<span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
				{shortDate(session.startedAt.toISOString())}
				{session.status === "in_progress" && <Badge variant="secondary">In progress</Badge>}
				{before != null && after != null && (
					<span className="ml-auto tabular-nums">
						{before} before, {after} after
					</span>
				)}
			</span>
			{session.outcomeSummary && <span>{session.outcomeSummary}</span>}
		</Link>
	);
}
