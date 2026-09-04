import Link from "next/link";
import { getTechniqueSearchPolicy, searchTechniques } from "@repo/db/queries";
import { embedQuery } from "@repo/ai/technique-embedding";
import { Heading } from "@repo/ui/components/heading";
import { getCachedSession } from "@/lib/auth";
import { StartSessionTrigger } from "@/src/features/chat/start-session-trigger";
import { APP_NAME } from "@/lib/app-name";

/**
 * End-of-article conversion block, rendered on every /learn page just above
 * the crisis <Disclaimer />. Reading a /learn article is always open (these
 * are public, indexable pages — no waitlist gate on the content itself); this
 * is the one place that invites the reader to act on what they just read.
 *
 * When `relatedQuery` is set, it surfaces up to three matching techniques
 * from the catalog — the same semantic search the chat uses
 * (`searchTechniques`, non-mutating, no usage logged) — each with its own
 * "Try in a session" trigger that opens the session dialog directly
 * (`StartSessionTrigger`), assistant-first, rather than a prefilled main
 * thread. This is the top-of-funnel → session path, and it keeps /learn
 * structurally linked to the technique library that gives it SEO weight.
 */
export async function ArticleCta({
	headline,
	body,
	relatedQuery,
}: {
	headline?: string;
	body?: string;
	/** Fuzzy phrase matched against the technique catalog for related cards. */
	relatedQuery?: string;
}) {
	// `proactive: false`, unlike the session-invite resolver. The
	// `ProactiveTier` restriction guards against a technique arriving on thin
	// signal — a vague read of a conversation, or a check-in tag. Neither applies
	// here: `relatedQuery` is author-set, and the reader chose to open an article
	// on this subject, so the page itself is the context. An article about
	// processing a trauma should be able to surface the trauma techniques it is
	// about, which is editorial curation rather than an unprompted intervention.
	const [related, session] = await Promise.all([
		relatedQuery
			? Promise.all([embedQuery(relatedQuery), getTechniqueSearchPolicy()])
					.then(([queryEmbedding, policy]) =>
						searchTechniques({ queryEmbedding, policy, proactive: false }),
					)
					.then((r) => r.slice(0, 3))
			: Promise.resolve([]),
		getCachedSession(),
	]);
	const loggedIn = Boolean(session);

	return (
		<section
			aria-labelledby="article-cta-heading"
			className="not-prose mt-4 flex flex-col gap-6 border-2 border-border bg-accent/20 p-6 shadow-sm sm:p-8"
		>
			<div className="flex flex-col gap-2">
				<Heading as="h2" size="h4" id="article-cta-heading">
					{headline ?? `Try it in your own words`}
				</Heading>
				<p className="text-muted-foreground text-balance">
					{body ??
						`${APP_NAME} walks you through evidence-based techniques in a real conversation, and turns what you share into the insights described above. Start whenever you're ready.`}
				</p>
			</div>

			{related.length > 0 && (
				<ul className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2">
					{related.map((t) => (
						<li key={t.slug} className="flex flex-col gap-3">
							<Link
								href={`/library/techniques/${t.slug}`}
								className="group flex flex-col gap-1"
							>
								<span className="font-heading text-xs font-normal text-muted-foreground">
									{t.school}
								</span>
								<span className="font-medium group-hover:underline">
									{t.name}
								</span>
								<span className="text-sm text-muted-foreground text-balance">
									{t.description}
								</span>
							</Link>
							<StartSessionTrigger
								techniqueSlug={t.slug}
								loggedIn={loggedIn}
								label="Try in a session"
								size="sm"
								className="self-start"
							/>
						</li>
					))}
				</ul>
			)}

			<Link
				href="/library/techniques"
				className="group inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted-foreground hover:text-accent-foreground"
			>
				Browse all techniques
			</Link>
		</section>
	);
}
