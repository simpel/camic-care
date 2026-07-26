import { FEATURE_TIERS, MODEL_PRICES, formatMicroUsd, getModel, type Feature } from "@repo/ai";
import { getUsageCostSummary } from "@repo/db/queries";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@repo/ui/shadcn/components/ui/card";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@repo/ui/shadcn/components/ui/table";

/** Tokens as a compact count, matching /you/billing's phrasing. */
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
 * This exists because token totals stop being comparable the moment two models
 * are in play: an output token on a conversation-tier model lists at ~50x an
 * input token on the extraction tier, so "2M tokens" can mean anything from
 * cents to dollars. The plan still *sells* tokens (a flat allowance plus
 * overage, which is why /you/billing stays in tokens) — this panel is where
 * the two views are reconciled.
 */
export async function LlmCostPanel() {
	const now = new Date();
	const summary = await getUsageCostSummary({ from: monthStart(now), to: now });

	// Which models are configured right now, so a row can be read as "this is
	// what we're currently spending on" vs "this is a model we used to use".
	const configured = new Map<string, Feature[]>();
	for (const feature of Object.keys(FEATURE_TIERS) as Feature[]) {
		const model = getModel(feature);
		configured.set(model, [...(configured.get(model) ?? []), feature]);
	}

	return (
		<Card>
			<CardHeader>
				<CardDescription>LLM cost this month (all accounts)</CardDescription>
				<CardTitle className="text-lg font-medium tabular-nums">
					{formatMicroUsd(summary.costMicroUsd)} · {formatTokens(summary.totalTokens)} tokens ·{" "}
					{summary.calls} calls
				</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-4">
				{summary.calls === 0 ? (
					<p className="text-sm text-muted-foreground">
						No model calls recorded since {monthStart(now).toISOString().slice(0, 10)}.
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
												<span className="ml-2 text-destructive">(unpriced)</span>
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
											{row.costMicroUsd === null ? "—" : formatMicroUsd(row.costMicroUsd)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				)}

				{summary.unpricedCalls > 0 && (
					<p className="text-sm text-destructive">
						{summary.unpricedCalls} call{summary.unpricedCalls === 1 ? "" : "s"} have no modeled
						cost, so the total above understates. Add the model&rsquo;s rates to{" "}
						<code>MODEL_PRICES</code> in <code>packages/ai/src/model-pricing.ts</code>.
					</p>
				)}
			</CardContent>
		</Card>
	);
}
