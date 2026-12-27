"use client";

import { setReportCadence } from "./actions";
import { REPORT_CADENCES, type ReportCadence } from "./cadence";
import { useSegmentedSave } from "./use-segmented-save";
import { SegmentedPicker } from "./segmented-picker";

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

/** Three-option segmented control for ReportPreference.cadence. */
export function CadencePicker({ initialCadence }: { initialCadence: ReportCadence }) {
	const { selected, isPending, handleChange } = useSegmentedSave<ReportCadence, ReportCadence>({
		initial: initialCadence,
		toOption: (value) => value,
		fromOption: (option) => option,
		toastId: "report-cadence",
		save: setReportCadence,
		successMessage: (option) => `Progress reports: ${LABELS[option].toLowerCase()}.`,
		errorMessage: "Couldn't update your report setting. Try again.",
	});

	return (
		<SegmentedPicker
			options={REPORT_CADENCES}
			labels={LABELS}
			descriptions={DESCRIPTIONS}
			selected={selected}
			isPending={isPending}
			onChange={handleChange}
			ariaLabel="Progress report cadence"
		/>
	);
}
