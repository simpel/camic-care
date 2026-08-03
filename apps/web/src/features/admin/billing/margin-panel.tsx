import { getBasePriceUsdCents, paidProfileWhere } from "@repo/billing";
import { formatMicroUsd } from "@repo/ai";
import { getUsageCostSummary } from "@repo/db/queries";
import { prisma } from "@repo/db";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** Start of the current calendar month, UTC — same window `LlmCostPanel` uses. */
function monthStart(now: Date): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

function formatUsd(dollars: number): string {
	return `$${dollars.toFixed(2)}`;
}

/**
 * App-wide margin for the current month: paid-subscriber count × the flat
 * plan price, against total AI cost (from `LlmCostPanel`'s same summary).
 *
 * Worth having its own panel because the plan is flat-rate now — nothing in
 * Stripe caps what a single heavy user can cost us, so this is the only place
 * that says whether the month is actually profitable.
 */
export async function MarginPanel({ className }: { className?: string } = {}) {
	const now = new Date();
	const from = monthStart(now);

	const [paidCount, summary, basePriceUsdCents] = await Promise.all([
		prisma.profile.count({ where: paidProfileWhere() }),
		getUsageCostSummary({ from, to: now }),
		getBasePriceUsdCents(),
	]);

	const paidPlanPriceUsd = basePriceUsdCents / 100;
	const revenue = paidCount * paidPlanPriceUsd;
	const cost = summary.costMicroUsd / 1_000_000;
	const margin = revenue - cost;
	const negative = margin < 0;

	return (
		<Card className={cn("ring-0", className)}>
			<CardHeader>
				<CardDescription>Margin this month</CardDescription>
				<CardTitle
					className={cn("text-lg font-medium tabular-nums", negative && "text-destructive")}
				>
					{formatUsd(margin)}
				</CardTitle>
			</CardHeader>
			<CardContent className="text-sm text-muted-foreground">
				{paidCount} paid subscriber{paidCount === 1 ? "" : "s"} &times; {formatUsd(paidPlanPriceUsd)}
				/month = {formatUsd(revenue)} revenue, against {formatMicroUsd(summary.costMicroUsd)} of AI
				cost.
				{negative && (
					<p className="mt-2 text-destructive">
						AI cost exceeded revenue this month — see the per-user breakdown on{" "}
						<code>/admin/users</code> for who&rsquo;s driving it.
					</p>
				)}
			</CardContent>
		</Card>
	);
}
