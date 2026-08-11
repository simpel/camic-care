import { ALL_FEATURES, MODEL_PRICES, formatMicroUsd, getModel, type Feature } from "@repo/ai";
import { getUsageCostSummary } from "@repo/db/queries";
import { StatTile } from "@repo/ui/components/stat-tile";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/shadcn/components/ui/table";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** Tokens as a compact count, matching /profile/billing's phrasing. */
function formatTokens(tokens: number): string {
	if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
	if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}k`;
	return String(tokens);
}

/** Start of the current calendar month, UTC — the same coarse window the
 * usage sweep and Stripe meter think in. Deliberately not a subscription
 * period: this is an account-wide operator view, and every subscription has
 * its own period. */
function monthStart(now: Date): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * What this month's LLM usage cost, by model — the read side of the per-call
 * cost recorded on every `LlmUsage` row (see packages/ai/src/model-pricing.ts).
 *
 * This is the operator view of the same numbers subscribers see on
 * /profile/billing: the plan sells a cost budget (60% of the fee, at provider
 * cost — see @repo/billing's plans.ts), so what a user spends and what we pay
 * are the same figure, and the margin is the rest of the fee. Per-model rows
 * are what token totals can't tell you: which model the spend actually went
 * to, and whether a tier change moved it.
 */
export type LlmCostPanelProps = {
	className?: string;
	/** Omit the cost/tokens/calls header line — for callers (e.g. the admin
	 * dashboard) that already show those same figures as stat tiles above
	 * this panel, so the numbers aren't stated twice. */
	hideSummary?: boolean;
	/** Window to sum over — defaults to the current calendar month. Pass the
	 * admin stats period range (see `/admin/billing`) to keep this table in
	 * sync with a period selector above it. */
	range?: { from: Date; to: Date };
};

export async function LlmCostPanel({
	className,
	hideSummary = false,
	range,
}: LlmCostPanelProps = {}) {
	const now = new Date();
	const { from, to } = range ?? { from: monthStart(now), to: now };
	const summary = await getUsageCostSummary({ from, to });

	// Which models are configured right now, so a row can be read as "this is
	// what we're currently spending on" vs "this is a model we used to use".
	const configured = new Map<string, Feature[]>();
	for (const feature of ALL_FEATURES as Feature[]) {
		const { modelId } = await getModel(feature);
		configured.set(modelId, [...(configured.get(modelId) ?? []), feature]);
	}

	return (
		<div className={cn("flex flex-col gap-6", className)}>
			{!hideSummary && (
				<div className="grid grid-cols-3 gap-8">
					<StatTile label="AI cost" value={formatMicroUsd(summary.costMicroUsd)} />
					<StatTile label="Tokens" value={formatTokens(summary.totalTokens)} />
					<StatTile label="Calls" value={summary.calls} />
				</div>
			)}
			<div className="flex flex-col gap-4">
				{summary.calls === 0 ? (
					<p className="text-sm text-muted-foreground">
						No model calls recorded since {from.toISOString().slice(0, 10)}.
					</p>
				) : (
					<div className="overflow-x-auto">
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Model</TableHead>
									<TableHead className="text-right">Calls</TableHead>
									<TableHead className="text-right">In</TableHead>
									<TableHead className="text-right">Out</TableHead>
									<TableHead className="text-right">Cost</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{summary.byModel.map((row) => (
									<TableRow key={row.model}>
										<TableCell className="font-mono text-xs">
											{row.model}
											{configured.has(row.model) && (
												<span className="ml-2 text-muted-foreground">(in use)</span>
											)}
											{!(row.model in MODEL_PRICES) && (
												<span className="ml-2 text-destructive">(unpriced — fallback rate)</span>
											)}
										</TableCell>
										<TableCell className="text-right tabular-nums">{row.calls}</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatTokens(row.inputTokens)}
											{row.cachedInputTokens > 0 && (
												<span className="text-muted-foreground">
													{" "}
													({formatTokens(row.cachedInputTokens)} cached)
												</span>
											)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatTokens(row.outputTokens)}
											{row.reasoningTokens > 0 && (
												<span className="text-muted-foreground">
													{" "}
													({formatTokens(row.reasoningTokens)} reasoning)
												</span>
											)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatMicroUsd(row.costMicroUsd)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}

				{summary.estimatedCalls > 0 && (
					<p className="text-sm text-destructive">
						{summary.estimatedCalls} call{summary.estimatedCalls === 1 ? "" : "s"} were charged at
						the pessimistic fallback rate because their model has no entry in{" "}
						<code>MODEL_PRICES</code> (<code>packages/ai/src/model-pricing.ts</code>) — the total
						above is an upper bound, and those users&rsquo; allowances were debited too heavily.
						Add the real rates.
					</p>
				)}
			</div>
		</div>
	);
}
