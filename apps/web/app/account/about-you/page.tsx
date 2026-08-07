import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getIntakeState } from "@repo/db/queries";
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
import { auth } from "@/lib/auth";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { NotesForm } from "@/src/features/about-you/notes-form";

export const metadata: Metadata = {
	title: "About you",
};

/**
 * Everything the companion knows about someone from talking with them, in one
 * place they can read and change. The demographic basics (name, year of
 * birth, pronouns, what you do) live on /profile instead — this page is a
 * top-level surface of its own, not a profile sub-page, since it's the
 * conversational notes and the summary built from them.
 *
 * This is the counterweight to injecting a formulation into every
 * conversation (see @repo/ai's buildClientContextPrompt): a companion that
 * carries a private account of somebody, which that person can neither see
 * nor correct, is a file being kept on them. The summary at the bottom is
 * shown verbatim — it's what the model reads, so it's what they should be
 * able to read too.
 */
export default async function AboutYouPage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}

	const intake = await getIntakeState(session.user.id);
	const notes = Object.fromEntries(intake.notes.map((n) => [n.topic, n.content]));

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
							<BreadcrumbPage className="text-accent-foreground">About you</BreadcrumbPage>
						</BreadcrumbItem>
					</BreadcrumbList>
				</Breadcrumb>
			</BreadcrumbPortal>

			<PageIntro className="pt-0 px-0 pb-6">
				<PageIntro.Main className="max-w-prose">
					<PageIntro.Title>About you</PageIntro.Title>
					<PageIntro.Description className="max-w-prose">
						This is what you&rsquo;ve told me about yourself, and what I read
						before every conversation we have. Change anything that&rsquo;s
						wrong, or clear it out &mdash; if you empty something, I&rsquo;ll ask
						about it again rather than assume.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="flex flex-col gap-6">
				<NotesForm notes={notes} />

				{intake.formulation && (
					<Section>
						<Section.Heading>The short version</Section.Heading>
						<Section.Intro className="max-w-prose">
							What gets summarised from the above and carried into every
							conversation. It rewrites itself when you change something here.
						</Section.Intro>
						<Section.Content>
							<div className="flex flex-col gap-2 border-2 border-border p-4 max-w-prose">
								<p className="text-sm leading-relaxed max-w-prose">{intake.formulation}</p>
								{intake.formulationStale && (
									<p className="text-xs text-muted-foreground max-w-prose">
										Your latest edits aren&rsquo;t in this yet &mdash; it&rsquo;ll
										catch up the next time we talk.
									</p>
								)}
							</div>
						</Section.Content>
					</Section>
				)}
			</div>
		</div>
	);
}
