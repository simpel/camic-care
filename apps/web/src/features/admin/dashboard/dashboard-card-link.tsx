import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Card } from "@repo/ui/shadcn/components/ui/card";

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
		<Link href={href} className="group/dashboard-card block">
			<Card className={cn("gap-4 p-6 transition-shadow hover:shadow-lg", className)}>{children}</Card>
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
