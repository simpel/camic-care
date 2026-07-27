"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { setReportCadence } from "./actions";
import { REPORT_CADENCES, type ReportCadence } from "./cadence";

/** Stable toast id — see the save-state UI flow in apps/web/CLAUDE.md. */
const TOAST = "report-cadence";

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
 * (apps/web/app/you/billing/overage-toggle.tsx), extended from two
 * buttons to three since cadence isn't binary.
 *
 * Optimistic doesn't mean unconfirmed: the flip is instant, but the toast
 * still runs pending→success→error so the user learns the server agreed
 * (see the save-state UI flow in apps/web/CLAUDE.md).
 */
export function CadencePicker({ initialCadence }: { initialCadence: ReportCadence }) {
	const [cadence, setCadence] = useState(initialCadence);
	const [isPending, startTransition] = useTransition();

	function handleChange(next: ReportCadence) {
		if (next === cadence || isPending) return;
		const previous = cadence;
		setCadence(next);
		startTransition(async () => {
			toast.loading("Saving…", { id: TOAST });
			const result = await setReportCadence(next);
			if (result.ok) {
				toast.success(`Progress reports: ${LABELS[next].toLowerCase()}.`, { id: TOAST });
			} else {
				setCadence(previous);
				toast.error("Couldn't update your report setting. Try again.", { id: TOAST });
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
						{/* The optimistic state has already moved to the clicked
						    option, so this is the button that did the work. */}
						{isPending && cadence === option && (
							<Loader2 className="size-4 animate-spin" aria-hidden />
						)}
						{LABELS[option]}
					</Button>
				))}
			</div>
			<p className="text-xs text-muted-foreground text-balance">{DESCRIPTIONS[cadence]}</p>
		</div>
	);
}
