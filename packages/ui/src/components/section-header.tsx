import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * Section heading with an optional right-aligned actions slot (e.g. an
 * "All sessions →" link). The actions cell carries a left border, stretches
 * to the title's height, and top-aligns its content. The border-b runs the
 * full width of whatever box this renders in (border and padding live on
 * the same elements, so a parent needs no extra margin/padding tricks to
 * keep the divider flush with its edges).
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
			<h2 className="border-r border-foreground/20 py-6 pr-6 pl-6 text-3xl font-semibold text-balance sm:py-12">
				{children}
			</h2>
			{actions ? (
				<div
					data-slot="section-header-actions"
					className="flex items-center border-l border-foreground/20 pr-6 pl-6"
				>
					{actions}
				</div>
			) : null}
		</div>
	);
}

export { SectionHeader };
