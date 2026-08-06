import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getIntakeState } from "@repo/db/queries";
import { BreadcrumbPortal } from "@repo/ui/components/breadcrumb-portal";
import { PageIntro } from "@repo/ui/components/page-intro";
import { Section } from "@repo/ui/components/section";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { NotesForm } from "../../../src/features/profile/about-you/notes-form";

export const metadata: Metadata = {
	title: "About you",
};

/**
 * Everything the companion knows about someone from talking with them, in one
 * place they can read and change. The demographic basics (name, year of
 * birth, pronouns, what you do) live on /profile instead — this page is the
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
				<BackRow label="About you" href="/profile/settings" />
			</BreadcrumbPortal>

			<PageIntro>
				<PageIntro.Main>
					<PageIntro.Title>About you</PageIntro.Title>
					<PageIntro.Description>
						This is what you&rsquo;ve told me about yourself, and what I read
						before every conversation we have. Change anything that&rsquo;s
						wrong, or clear it out &mdash; if you empty something, I&rsquo;ll ask
						about it again rather than assume.
					</PageIntro.Description>
				</PageIntro.Main>
			</PageIntro>

			<div className="mx-auto flex w-full container-standard flex-col px-4 pb-16">
				<NotesForm notes={notes} />

				{intake.formulation && (
					<Section>
						<Section.Heading>The short version</Section.Heading>
						<Section.Intro>
							What gets summarised from the above and carried into every
							conversation. It rewrites itself when you change something here.
						</Section.Intro>
						<Section.Content>
							<div className="flex flex-col gap-2 border-2 border-border p-4">
								<p className="text-sm leading-relaxed">{intake.formulation}</p>
								{intake.formulationStale && (
									<p className="text-xs text-muted-foreground">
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
