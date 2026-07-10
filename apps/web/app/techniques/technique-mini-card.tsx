import Link from "next/link";
import type { Category, School, Technique } from "@repo/db";

type TechniqueWithRelations = Technique & {
	school: School;
	category: Category;
};

export function TechniqueMiniCard({
	technique,
}: {
	technique: TechniqueWithRelations;
}) {
	return (
		<Link
			href={`/techniques/${technique.slug}`}
			className="group flex flex-col gap-1.5"
		>
			<span className="font-heading text-xs font-normal text-muted-foreground">
				{technique.category.name}
			</span>
			<h3 className="text-base leading-snug font-medium text-balance group-hover:underline">
				{technique.name}
			</h3>
			<p className="text-xs text-muted-foreground text-balance group-hover:text-accent-foreground/80">
				{technique.tagline ?? technique.description}
			</p>
		</Link>
	);
}
