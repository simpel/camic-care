import Link from "next/link";
import type { Category, School, Technique } from "@repo/db";

type TechniqueWithRelations = Technique & {
	school: School;
	category: Category;
};

export function FeaturedTechniqueCard({
	technique,
}: {
	technique: TechniqueWithRelations;
}) {
	return (
		<Link
			href={`/techniques/${technique.slug}`}
			className="group flex flex-col gap-4 border-2 border-border bg-secondary p-6 shadow-[3px_3px_0px_rgba(0,0,0,0.1)] transition-colors hover:bg-accent hover:text-accent-foreground"
		>
			<p className="font-heading text-sm font-normal text-muted-foreground group-hover:text-accent-foreground/80">
				{technique.category.name}
			</p>
			<h2 className="text-2xl font-semibold text-balance group-hover:underline">
				{technique.name}
			</h2>
			<p className="text-base text-muted-foreground text-balance group-hover:text-accent-foreground/80">
				{technique.tagline ?? technique.description}
			</p>
		</Link>
	);
}
