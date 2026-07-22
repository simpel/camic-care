import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * Section heading with an optional right-aligned actions slot (e.g. an
 * "All sessions →" link). The actions cell carries a left border, stretches
 * to the title's height, and top-aligns its content. Pass full-bleed
 * margins (e.g. `-mx-6 px-6 sm:mx-0 sm:px-0`) via `className` when the
 * divider should run to the container edges.
 */
function SectionHeader({
	children,
	actions,
	className,
}: {
	children: React.ReactNode;
	actions?: React.ReactNode;
	className?: string;
}) {
	return (
		<div
			data-slot="section-header"
			className={cn(
				"flex items-stretch justify-between border-b border-foreground/20",
				className
			)}
		>
			<h2 className="border-r border-foreground/20 py-6 pr-6 text-3xl font-semibold text-balance sm:py-12 sm:pr-12">
				{children}
			</h2>
			{actions ? (
				<div
					data-slot="section-header-actions"
					className="flex items-start border-l border-foreground/20 py-6 pl-6 sm:py-12 sm:pl-12"
				>
					{actions}
				</div>
			) : null}
		</div>
	);
}

export { SectionHeader };
