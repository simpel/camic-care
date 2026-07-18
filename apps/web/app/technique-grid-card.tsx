import Link from "next/link";
import type { Category, School, Technique } from "@repo/db";
import { WordMark } from "@repo/ui/components/word-mark";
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
	return (
		<Link
			href={`/techniques/${technique.slug}`}
			className={cn(
				"group flex h-full flex-col justify-between gap-2 overflow-hidden border-r border-b border-foreground/20 p-5",
				size === "large" && styles.large,
				size === "wide" && styles.wide
			)}
		>
			<span className="font-heading text-xs font-normal text-muted-foreground">
				{technique.category.name}
			</span>
			<div className="flex min-w-0 flex-col gap-1.5">
				<div className="flex items-baseline justify-between gap-1.5">
					<h3
						className={cn(
							"line-clamp-2 min-w-0 font-medium text-balance group-hover:underline",
							size === "large" ? "text-2xl" : "text-base"
						)}
					>
						{technique.name}
					</h3>
					<WordMark
						className={cn(
							"shrink-0 text-muted-foreground group-hover:text-foreground",
							size === "large" ? "text-4xl" : "text-2xl"
						)}
					>
						&gt;
					</WordMark>
				</div>
				<p className="truncate text-sm text-muted-foreground">
					{technique.tagline ?? technique.description}
				</p>
			</div>
		</Link>
	);
}
