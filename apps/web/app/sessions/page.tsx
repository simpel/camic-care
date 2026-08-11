import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from "@repo/ui/shadcn/components/ui/breadcrumb";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { listUnifiedSessions, MAX_UNIFIED_SESSIONS } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { privatePageMetadata } from "@/lib/metadata";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { SessionRow } from "@/src/features/sessions/session-row";

// Private/authenticated — this page lists the caller's own conversations,
// so it must never be indexed or shared.
export const metadata: Metadata = privatePageMetadata({ title: "Sessions" });

/**
 * The user-facing index of every session across both surfaces — in-app
 * technique sessions and saved Claude conversations (`listUnifiedSessions`,
 * previously only consumed by the `sessions_list` MCP tool). Split into two
 * groups by `status`: "Ongoing" links straight into the live, continuable
 * thread (`/sessions/[slug]` renders `ChatClient` for an in-progress
 * session); "Finished" links to the same route, which renders a read-only
 * transcript for a completed one — a Claude-originated summary is always in
 * this group since it has no continuable thread behind it.
 */
export default async function SessionsPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}

	const sessions = await listUnifiedSessions(session.user.id, MAX_UNIFIED_SESSIONS);
	const ongoing = sessions.filter((s) => s.status === "in_progress");
	const finished = sessions.filter((s) => s.status === "completed");

	return (
		<div className="flex flex-col">
			<BreadcrumbPortal>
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
							<BreadcrumbPage className="text-accent-foreground">Sessions</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>Sessions</PageIntro.Title>
					<PageIntro.Description>
						Every technique session and saved conversation, in one place — pick up an
						ongoing one where you left off, or look back on one you finished.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
				{sessions.length === 0 ? (
					<p className="py-8 text-center text-sm text-muted-foreground">
						No sessions yet — start a technique from{" "}
						<Link href="/library/techniques" className="underline hover:no-underline">
							the library
						</Link>{" "}
						to begin one.
					</p>
				) : (
					<>
						{ongoing.length > 0 && (
							<Section>
								<Section.Heading>Ongoing</Section.Heading>
								<div className="flex flex-col">
									{ongoing.map((s) => (
										<SessionRow key={`${s.source}:${s.id}`} session={s} />
									))}
								</div>
							</Section>
						)}
						{finished.length > 0 && (
							<Section>
								<Section.Heading>Finished</Section.Heading>
								<div className="flex flex-col">
									{finished.map((s) => (
										<SessionRow key={`${s.source}:${s.id}`} session={s} />
									))}
								</div>
							</Section>
						)}
					</>
				)}
			</div>
		</div>
	);
}
