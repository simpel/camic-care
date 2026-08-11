import Link from "next/link";
import type { Area, School, Technique } from "@repo/db";
import type { TechniqueImageRow } from "@repo/db/queries";
import { Heading } from "@repo/ui/components/heading";
import { TechniqueThumbnail } from "./technique-thumbnail";

type TechniqueWithRelations = Technique & {
	school: School;
	area: Area;
};

export function TechniqueMiniCard({
	technique,
	image,
}: {
	technique: TechniqueWithRelations;
	image: TechniqueImageRow | undefined;
}) {
	return (
		<Link
			href={`/library/techniques/${technique.slug}`}
			className="group flex flex-col gap-3"
		>
			<TechniqueThumbnail title={technique.name} image={image} />

			<div className="flex flex-col gap-1.5">
				<Heading as="h3" size="h4" className="group-hover:underline">
					{technique.name}
				</Heading>
				<p className="text-muted-foreground text-balance group-hover:text-accent-foreground/80">
					{technique.description}
				</p>
			</div>
		</Link>
	);
}
