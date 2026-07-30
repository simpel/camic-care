import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Category, School, Technique } from "@repo/db";
import { Badge } from "@repo/ui/shadcn/components/ui/badge";
import { cn } from "@repo/ui/shadcn/lib/utils";
import styles from "./techniques-grid.module.css";

type TechniqueWithRelations = Technique & {
	school: School;
	category: Category;
};

export function TechniqueGridCard({
	technique,
	size,
}: {
	technique: TechniqueWithRelations;
	size: "large" | "wide" | "regular";
}) {
	const isLarge = size === "large";

	return (
		<Link
			href={`/techniques/${technique.slug}`}
			className={cn(
				"group flex h-full flex-col justify-between gap-2 overflow-hidden border-r border-b border-foreground/20 p-5",
				size === "large" && styles.large,
				size === "wide" && styles.wide
			)}
		>
			<Badge variant="secondary" className="self-start">
				{technique.category.name}
			</Badge>
			<div className="flex min-w-0 flex-col gap-1.5">
				<div className="flex items-start justify-between gap-1.5">
					<h3
						className={cn(
							"line-clamp-2 min-w-0 font-medium text-balance group-hover:underline",
							isLarge ? "text-base sm:text-2xl" : "text-base"
						)}
					>
						{technique.name}
					</h3>
					<ChevronRight
						className={cn(
							"shrink-0 text-muted-foreground group-hover:text-foreground",
							isLarge ? "size-5 sm:size-8" : "size-5"
						)}
					/>
				</div>
				<p className="truncate text-sm text-muted-foreground">
					{technique.tagline ?? technique.description}
				</p>
			</div>
		</Link>
	);
}
