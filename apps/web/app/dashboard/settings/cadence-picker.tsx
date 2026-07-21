"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { setReportCadence } from "./actions";
import { REPORT_CADENCES, type ReportCadence } from "./cadence";

const LABELS: Record<ReportCadence, string> = {
	weekly: "Weekly",
	monthly: "Monthly",
	off: "Off",
};

const DESCRIPTIONS: Record<ReportCadence, string> = {
	weekly: "A progress report email arrives every Monday, covering the week before.",
	monthly: "A progress report email arrives on the 1st, covering the month before.",
	off: "No progress report emails.",
};

/**
 * Three-option segmented control for ReportPreference.cadence — same
 * optimistic-update-with-rollback idiom as OverageToggle
 * (apps/web/app/dashboard/billing/overage-toggle.tsx), extended from two
 * buttons to three since cadence isn't binary.
 */
export function CadencePicker({ initialCadence }: { initialCadence: ReportCadence }) {
	const [cadence, setCadence] = useState(initialCadence);
	const [isPending, startTransition] = useTransition();

	function handleChange(next: ReportCadence) {
		if (next === cadence || isPending) return;
		const previous = cadence;
		setCadence(next);
		startTransition(async () => {
			const result = await setReportCadence(next);
			if (!result.ok) {
				setCadence(previous);
				toast.error("Couldn't update your report setting. Try again.");
			}
		});
	}

	return (
		<div className="flex flex-col gap-2">
			<div
				className="inline-flex w-fit border-2 border-border"
				role="group"
				aria-label="Progress report cadence"
			>
				{REPORT_CADENCES.map((option, index) => (
					<Button
						key={option}
						type="button"
						variant={cadence === option ? "default" : "ghost"}
						className={index === 0 ? "rounded-none" : "rounded-none border-l-2 border-border"}
						disabled={isPending}
						aria-pressed={cadence === option}
						onClick={() => handleChange(option)}
					>
						{LABELS[option]}
					</Button>
				))}
			</div>
			<p className="text-xs text-muted-foreground text-balance">{DESCRIPTIONS[cadence]}</p>
		</div>
	);
}
