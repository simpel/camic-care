import { formatMicroUsd } from "@repo/ai";
import { getMarginReport, type FeatureMarginTotals, type PresetMarginTotals } from "@repo/db/queries";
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

/** Realized-margin % as a compact display string, e.g. 100 -> "+100%",
 * -12.3 -> "-12.3%". Sign always shown — margin can be negative (a
 * misconfigured or deliberately negative preset). */
function formatMarginPercent(percent: number): string {
	const sign = percent > 0 ? "+" : "";
	return `${sign}${percent.toFixed(1)}%`;
}

function MarginRows({ rows, label }: { rows: (FeatureMarginTotals | PresetMarginTotals)[]; label: (row: FeatureMarginTotals | PresetMarginTotals) => string }) {
	if (rows.length === 0) {
		return <p className="text-sm text-muted-foreground">No model calls recorded in this window.</p>;
	}
	return (
		<div className="overflow-x-auto">
			<Table>
				<TableHeader>
					<TableRow>
						<TableHead></TableHead>
						<TableHead className="text-right">Cost</TableHead>
						<TableHead className="text-right">Charged</TableHead>
						<TableHead className="text-right">Margin $</TableHead>
						<TableHead className="text-right">Margin %</TableHead>
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.map((row, i) => (
						<TableRow key={i}>
							<TableCell className="font-medium">{label(row)}</TableCell>
							<TableCell className="text-right tabular-nums">{formatMicroUsd(row.costMicroUsd)}</TableCell>
							<TableCell className="text-right tabular-nums">{formatMicroUsd(row.chargedMicroUsd)}</TableCell>
							<TableCell
								className={cn(
									"text-right tabular-nums",
									row.marginMicroUsd < 0 && "text-destructive",
								)}
							>
								{formatMicroUsd(row.marginMicroUsd)}
							</TableCell>
							<TableCell
								className={cn(
									"text-right tabular-nums",
									row.marginPercentRealized < 0 && "text-destructive",
								)}
							>
								{formatMarginPercent(row.marginPercentRealized)}
							</TableCell>
						</TableRow>
					))}
				</TableBody>
			</Table>
		</div>
	);
}

/**
 * Realized margin — what was actually charged vs. actual modeled cost,
 * sourced from `LlmUsage.marginPercentAtCall`'s per-call snapshot (issue
 * #163, part of #157's admin-configurable model presets). Deliberately a
 * separate panel from `LlmCostPanel`: that one is the COGS view (spend by
 * model), this is the pricing view (charged vs. cost, by feature/preset) —
 * "realized" because it reflects what a call actually charged at the time,
 * not what a preset's margin is configured to *right now*.
 */
export async function MarginPanel({ range }: { range: { from: Date; to: Date } }) {
	const report = await getMarginReport(range);

	return (
		<div className="flex flex-col gap-6">
			<div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
				<StatTile label="Cost" value={formatMicroUsd(report.aggregate.costMicroUsd)} />
				<StatTile label="Charged" value={formatMicroUsd(report.aggregate.chargedMicroUsd)} />
				<StatTile label="Margin" value={formatMicroUsd(report.aggregate.marginMicroUsd)} />
				<StatTile label="Realized margin" value={formatMarginPercent(report.aggregate.marginPercentRealized)} />
			</div>

			<div className="flex flex-col gap-2">
				<h4 className="text-sm font-medium text-muted-foreground">By feature</h4>
				<MarginRows rows={report.byFeature} label={(row) => (row as FeatureMarginTotals).feature} />
			</div>

			<div className="flex flex-col gap-2">
				<h4 className="text-sm font-medium text-muted-foreground">By preset</h4>
				<MarginRows rows={report.byPreset} label={(row) => (row as PresetMarginTotals).presetName} />
			</div>
		</div>
	);
}
