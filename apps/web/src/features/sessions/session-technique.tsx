"use client";

import Link from "next/link";
import { ArrowUpRight, Clock, Compass, Gauge } from "lucide-react";
import type { SessionTechniqueSummary } from "@repo/db/queries";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { cn } from "@repo/ui/shadcn/lib/utils";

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

/** What someone weighs before starting: the school, how long it takes and what
 * kind of effort it asks for. */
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

/** What the technique is for, above the first message. Its page opens in a new
 * tab, so reading about it never costs someone the session they are in. */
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
					href={`/techniques/${technique.slug}`}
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

