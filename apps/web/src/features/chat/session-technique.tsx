"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Clock, Compass, Gauge } from "lucide-react";
import type { SessionTechniqueSummary } from "@repo/db/queries";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * What a session says about the technique it's running, everywhere a session
 * is on screen — the live sheet (`session-sheet.tsx`) and the `/sessions/
 * {slug}` modal (`session-detail-modal.tsx`) alike.
 *
 * A session used to name its technique once, as a dialog title, and that was
 * all: nothing said what kind of thing it was, how long it runs, or where to
 * read more — the one screen in the app built around a single technique was
 * the one that showed the least about it. These three pieces are that,
 * split by how long each earns its space:
 *
 * - `SessionTechniqueChips` — school, duration, effort. Sits in the dialog
 *   header, which never scrolls away, so this is the persistent badge.
 * - `SessionTechniqueStrip` — the fuller framing (tagline, what it's best
 *   for, a link to the technique's own page), rendered at the top of the
 *   transcript where it scrolls off once the session is under way.
 */

/** Human label for `Technique.effort` (see the enum in schema.prisma) — the
 * shape of the commitment, which the duration alone doesn't tell you: ten
 * minutes of structured writing is not ten minutes of breathing. */
const EFFORT_LABELS: Record<string, string> = {
	micro: "Micro practice",
	short: "Short exercise",
	structured: "Structured",
	course: "Runs over sessions",
};

/** "5 min" when the range is a point, "5–10 min" otherwise — an en dash, and
 * the unit said once. */
export function formatSessionDuration(min: number, max: number): string {
	return min === max ? `${min} min` : `${min}–${max} min`;
}

/**
 * The technique's facets as a chip row. Kept to three: what school it comes
 * from, how long it takes, and what kind of effort it asks for — the three
 * things someone weighs before committing to an exercise. Everything else
 * about the technique is one tap away in the strip below.
 */
export function SessionTechniqueChips({
	technique,
	className,
}: {
	technique: SessionTechniqueSummary;
	className?: string;
}) {
	return (
		<div className={cn("flex flex-wrap items-center gap-1.5", className)}>
			<Badge variant="secondary" className="gap-1.5">
				<Compass className="size-3" aria-hidden />
				{technique.school}
			</Badge>
			<Badge variant="secondary" className="gap-1.5">
				<Clock className="size-3" aria-hidden />
				{formatSessionDuration(technique.durationMinutesMin, technique.durationMinutesMax)}
			</Badge>
			{EFFORT_LABELS[technique.effort] && (
				<Badge variant="secondary" className="gap-1.5">
					<Gauge className="size-3" aria-hidden />
					{EFFORT_LABELS[technique.effort]}
				</Badge>
			)}
		</div>
	);
}

/**
 * The framing block above a session's first message: what this technique is
 * for in the author's own words, and a way out to the full write-up.
 *
 * Deliberately part of the scrolling transcript rather than pinned: it's
 * orientation for the first ten seconds, and once the exercise is running the
 * header's chips are all that still needs to be true on screen. The link
 * opens the technique's library page in a new tab so reading about it never
 * costs someone the session they're in the middle of.
 */
export function SessionTechniqueStrip({ technique }: { technique: SessionTechniqueSummary }) {
	return (
		<div
			data-component="SessionTechniqueStrip"
			className="flex animate-in fade-in-0 slide-in-from-bottom-1 flex-col gap-2 rounded-xl border-2 border-border bg-secondary/60 p-4 duration-300"
		>
			<div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
				<p className="font-heading text-xs text-muted-foreground">
					{technique.school} · {technique.area}
				</p>
				<Link
					href={`/library/techniques/${technique.slug}`}
					target="_blank"
					rel="noreferrer"
					className="inline-flex items-center gap-0.5 text-xs font-medium underline underline-offset-2 hover:text-primary"
				>
					About this technique
					<ArrowUpRight className="size-3.5" aria-hidden />
				</Link>
			</div>
			{technique.tagline && <p className="text-sm text-balance">{technique.tagline}</p>}
			{technique.bestForSummary && (
				<p className="text-xs text-muted-foreground">
					<span className="font-medium text-foreground">Best for:</span> {technique.bestForSummary}
				</p>
			)}
		</div>
	);
}

/**
 * The technique a session surface is showing, hydrating itself when it wasn't
 * handed one.
 *
 * Both live start paths (`POST /api/chat/sessions`, `startSessionForTechnique`)
 * resolve the technique server-side already and pass `initial`, so the header
 * and strip are there in the first paint. What needs the fetch is a session
 * *reopened* from a start row in the main thread: that row is a persisted
 * message, and all it carries is the technique's slug (older rows carry not
 * even that, and this returns null — the surface then shows the name alone,
 * exactly as it did before any of this existed).
 *
 * A failed fetch is the same non-event: a session must never be worse than
 * openable because the decoration around it didn't load.
 */
export function useSessionTechnique(
	slug: string | null | undefined,
	initial?: SessionTechniqueSummary | null,
): SessionTechniqueSummary | null {
	const [technique, setTechnique] = useState<SessionTechniqueSummary | null>(initial ?? null);

	useEffect(() => {
		if (technique || !slug) return;
		let cancelled = false;
		void (async () => {
			try {
				const res = await fetch(`/api/techniques/${encodeURIComponent(slug)}/session-brief`);
				if (!res.ok) return;
				const brief = (await res.json()) as SessionTechniqueSummary;
				if (!cancelled) setTechnique(brief);
			} catch {
				// See the doc comment: nothing about a session depends on this.
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [slug, technique]);

	return technique;
}
