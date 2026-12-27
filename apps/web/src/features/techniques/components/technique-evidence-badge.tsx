import { BookOpen } from "lucide-react";
import { Heading } from "@repo/ui/components/heading";
import { cn } from "@repo/ui/shadcn/lib/utils";

interface TechniqueEvidenceBadgeProps {
	sources: string[];
	className?: string;
}

export function TechniqueEvidenceBadge({ sources, className }: TechniqueEvidenceBadgeProps) {
	if (!sources || sources.length === 0) return null;

	return (
		<section
			className={cn(
				"not-prose my-8 flex flex-col gap-4 rounded-3xl border border-border/60 bg-muted/20 p-6 md:p-8",
				className,
			)}
		>
			<div className="flex items-center gap-2 text-foreground">
				<BookOpen className="h-5 w-5 text-primary" />
				<Heading as="h3" size="h4">
					Clinical & Empirical Sources
				</Heading>
			</div>

			<ul className="flex flex-col gap-3">
				{sources.map((source, idx) => (
					<li
						key={idx}
						className="flex items-start gap-2.5 font-mono text-xs leading-relaxed text-muted-foreground"
					>
						<span className="shrink-0 font-bold text-primary">[{idx + 1}]</span>
						<span>{source}</span>
					</li>
				))}
			</ul>
		</section>
	);
}
