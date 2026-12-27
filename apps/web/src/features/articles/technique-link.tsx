import { cache } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getTechniqueSummary } from "@repo/db/queries";
import { getCachedSession } from "@/lib/auth";
import { TechniqueHoverCard } from "./technique-hover-card";

// Deduped within a single render so two links to the same technique in one
// article only hit the database once.
const loadSummary = cache((slug: string) => getTechniqueSummary(slug));

/**
 * Server wrapper for an inline `/library/techniques/<slug>` link in a
 * /library/articles article (wired in via `mdx-components.tsx`'s `a`
 * override). Looks the technique up
 * and, when found, hands off to the interactive `TechniqueHoverCard`; if the
 * slug doesn't resolve (a typo, or a link to a non-technique route that
 * slipped through), it degrades to a plain link so the prose never breaks.
 */
export async function TechniqueLink({
	href,
	className,
	children,
}: {
	href: string;
	className?: string;
	children: ReactNode;
}) {
	const slug = href
		.replace(/^\/library\/techniques\//, "")
		.replace(/[#?].*$/, "")
		.replace(/\/$/, "");

	const summary = slug ? await loadSummary(slug) : null;

	if (!summary) {
		return (
			<Link href={href} className={className}>
				{children}
			</Link>
		);
	}

	// Request-memoized (getCachedSession) — an article can carry many of these
	// links, but they all share the one underlying session lookup.
	const session = await getCachedSession();

	return (
		<TechniqueHoverCard
			slug={summary.slug}
			name={summary.name}
			description={summary.description}
			href={href}
			className={className}
			loggedIn={Boolean(session)}
		>
			{children}
		</TechniqueHoverCard>
	);
}
