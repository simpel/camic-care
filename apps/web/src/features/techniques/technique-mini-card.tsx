import Link from "next/link";
import type { Area, School, Technique } from "@repo/db";
import { Heading } from "@repo/ui/components/heading";

type TechniqueWithRelations = Technique & {
	school: School;
	area: Area;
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

			<Heading as="h3" size="h4" className="group-hover:underline">
				{technique.name}
			</Heading>
			<p className="text-muted-foreground text-balance group-hover:text-accent-foreground/80">
				{technique.description}
			</p>
		</Link>
	);
}
