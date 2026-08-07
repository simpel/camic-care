"use client";

import { setCheckinEmailPreference } from "./actions";
import {
	CHECKIN_EMAIL_CADENCES,
	type CheckinEmailCadence,
	type CheckinEmailSetting,
} from "./checkin-email";
import { useSegmentedSave } from "./use-segmented-save";
import { SegmentedPicker } from "./segmented-picker";

type Option = "off" | CheckinEmailCadence;

const OPTIONS: Option[] = ["off", ...CHECKIN_EMAIL_CADENCES];

const LABELS: Record<Option, string> = {
	off: "Off",
	daily: "Daily",
	weekly: "Weekly",
};

const DESCRIPTIONS: Record<Option, string> = {
	off: "No check-in emails.",
	daily: "A quick mood check-in email arrives every day you haven't logged one.",
	weekly: "A quick mood check-in email arrives once a week if you haven't logged one.",
};

/**
 * Check-in email preference control: a single Off/Daily/Weekly segmented
 * choice backing CheckinEmailPreference's `enabled` + `cadence` pair.
 */
export function CheckinEmailPicker({ initialSetting }: { initialSetting: CheckinEmailSetting }) {
	const { selected, isPending, handleChange } = useSegmentedSave<CheckinEmailSetting, Option>({
		initial: initialSetting,
		toOption: (setting) => (setting.enabled ? setting.cadence : "off"),
		fromOption: (option, previous) =>
			option === "off" ? { ...previous, enabled: false } : { enabled: true, cadence: option },
		toastId: "checkin-email-preference",
		save: setCheckinEmailPreference,
		successMessage: (option) => `Check-in emails: ${LABELS[option].toLowerCase()}.`,
		errorMessage: "Couldn't update your check-in email setting. Try again.",
	});

	return (
		<SegmentedPicker
			options={OPTIONS}
			labels={LABELS}
			descriptions={DESCRIPTIONS}
			selected={selected}
			isPending={isPending}
			onChange={handleChange}
			ariaLabel="Check-in email cadence"
		/>
	);
}
