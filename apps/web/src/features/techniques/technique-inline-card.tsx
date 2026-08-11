import Link from "next/link";
import type { Area, School, Technique } from "@repo/db";

type TechniqueWithRelations = Technique & {
	school: School;
	area: Area;
};

// Embedded inline an area article (AreaMarkdown's {{technique:slug}} marker)
// at the point the copy actually discusses a technique — richer than
// TechniqueMiniCard's catalog-grid treatment since it carries the
// benefit/best-for/safety fields as supporting evidence for that paragraph.
export function TechniqueInlineCard({
	technique,
}: {
	technique: TechniqueWithRelations;
}) {
	return (
		<Link
			href={`/library/techniques/${technique.slug}`}
			className="group not-prose flex flex-col gap-4 border-2 border-border bg-secondary p-6 shadow-[3px_3px_0px_rgba(0,0,0,0.1)] transition-colors hover:bg-accent hover:text-accent-foreground"
		>
			<div className="flex flex-col gap-1.5">
				<span className="font-heading text-xs font-normal text-muted-foreground group-hover:text-accent-foreground/80">
					{technique.school.name}
				</span>
				<h3 className="text-xl font-semibold text-balance group-hover:underline">
					{technique.name}
				</h3>
				{technique.tagline && (
					<p className="text-sm text-muted-foreground text-balance group-hover:text-accent-foreground/80">
						{technique.tagline}
					</p>
				)}
			</div>

			{technique.benefitSummary && (
				<p className="text-base leading-relaxed text-balance group-hover:text-accent-foreground/90">
					{technique.benefitSummary}
				</p>
			)}

			{technique.bestForSummary && (
				<p className="text-sm text-muted-foreground group-hover:text-accent-foreground/80">
					<span className="font-medium text-foreground group-hover:text-accent-foreground">
						Best for:
					</span>{" "}
					{technique.bestForSummary}
				</p>
			)}

			<span className="text-sm font-medium underline underline-offset-2">
				Try {technique.name} →
			</span>
		</Link>
	);
}
