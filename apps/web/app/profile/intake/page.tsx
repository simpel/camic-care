import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getIntakeState } from "@repo/db/queries";
import { auth } from "@/lib/auth";
import { BackRow } from "@/src/components/back-row";
import { PATHNAME_HEADER, signInUrl } from "@/lib/redirect";
import { IntakeForm } from "../../../src/features/profile/intake/intake-form";

export const metadata: Metadata = {
	title: "About you",
};

/**
 * Everything the companion knows about someone, in one place they can read
 * and change.
 *
 * This is the counterweight to injecting a formulation into every
 * conversation (see @repo/ai's buildClientContextPrompt): a companion that
 * carries a private account of somebody, which that person can neither see
 * nor correct, is a file being kept on them. The summary at the bottom is
 * shown verbatim — it's what the model reads, so it's what they should be
 * able to read too.
 */
export default async function IntakePage() {
	const h = await headers();
	const session = await auth.api.getSession({ headers: h });
	if (!session) {
		redirect(signInUrl(h.get(PATHNAME_HEADER)));
	}

	const intake = await getIntakeState(session.user.id);
	const notes = Object.fromEntries(intake.notes.map((n) => [n.topic, n.content]));

	return (
		<div className="mx-auto flex w-full container-standard flex-col gap-6 px-4 py-8">
			<BackRow label="About you" href="/profile/settings" />

			<p className="max-w-prose text-sm text-muted-foreground text-balance">
				This is what you&rsquo;ve told me about yourself, and what I read before
				every conversation we have. Change anything that&rsquo;s wrong, or clear
				it out &mdash; if you empty something, I&rsquo;ll ask about it again
				rather than assume.
			</p>

			<IntakeForm
				facts={{
					name: intake.name ?? "",
					birthYear: intake.birthYear?.toString() ?? "",
					pronouns: intake.pronouns ?? "",
					occupation: intake.occupation ?? "",
				}}
				notes={notes}
			/>

			{intake.formulation && (
				<section className="flex flex-col gap-2 border-2 border-border p-4">
					<h2 className="text-lg font-medium">The short version</h2>
					<p className="text-sm text-muted-foreground text-balance">
						What gets summarised from the above and carried into every
						conversation. It rewrites itself when you change something here.
					</p>
					<p className="text-sm leading-relaxed">{intake.formulation}</p>
					{intake.formulationStale && (
						<p className="text-xs text-muted-foreground">
							Your latest edits aren&rsquo;t in this yet &mdash; it&rsquo;ll
							catch up the next time we talk.
						</p>
					)}
				</section>
			)}
		</div>
	);
}
