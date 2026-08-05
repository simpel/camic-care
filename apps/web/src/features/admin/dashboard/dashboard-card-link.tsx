import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** Shared container + CTA row for the dashboard's one-off metric cards
 * (growth, profit, usage) — same card chrome as `@repo/ui`'s `MetricCard`,
 * but factored out here since these cards' inner layout is bespoke per
 * metric rather than a single generic value+trend shape. */
export function DashboardCardLink({
	href,
	className,
	children,
}: {
	href: string;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<Link
			href={href}
			className={cn(
				"group/dashboard-card flex flex-col gap-4 rounded-[min(var(--radius-4xl),24px)] bg-card p-6 ring-1 ring-foreground/5 transition hover:ring-foreground/20 dark:ring-foreground/10 dark:hover:ring-foreground/20",
				className
			)}
		>
			{children}
		</Link>
	);
}

export function DashboardCardCta({ children }: { children: React.ReactNode }) {
	return (
		<span className="mt-auto flex items-center gap-1 text-sm font-medium text-accent-foreground group-hover/dashboard-card:underline">
			{children}
			<ArrowRight className="size-3.5 transition-transform group-hover/dashboard-card:translate-x-0.5" />
		</span>
	);
}
