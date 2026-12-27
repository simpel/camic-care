"use client";

import { setSessionInviteEnabled } from "./actions";
import { useSegmentedSave } from "./use-segmented-save";
import { SegmentedPicker } from "./segmented-picker";

type Option = "off" | "on";

const OPTIONS: Option[] = ["off", "on"];

const LABELS: Record<Option, string> = {
	off: "Off",
	on: "On",
};

const DESCRIPTIONS: Record<Option, string> = {
	off: "No session-invite emails.",
	on: "If a real pattern shows up in your check-ins, you may get an email inviting you to start a session.",
};

/**
 * Session-invite preference control: a single Off/On segmented choice
 * backing SessionInvitePreference.enabled. Off by default (see
 * docs/decisions/checkin-vs-session.md — a schedule never earns the right
 * to ask for a session, only a detected pattern does, so this is
 * deliberately not offered at onboarding, settings-only).
 */
export function SessionInviteToggle({ initialEnabled }: { initialEnabled: boolean }) {
	const { selected, isPending, handleChange } = useSegmentedSave<Option, Option>({
		initial: initialEnabled ? "on" : "off",
		toOption: (value) => value,
		fromOption: (option) => option,
		toastId: "session-invite-preference",
		save: (option) => setSessionInviteEnabled(option === "on"),
		successMessage: (option) => `Session invites: ${option}.`,
		errorMessage: "Couldn't update your session-invite setting. Try again.",
	});

	return (
		<SegmentedPicker
			options={OPTIONS}
			labels={LABELS}
			descriptions={DESCRIPTIONS}
			selected={selected}
			isPending={isPending}
			onChange={handleChange}
			ariaLabel="Session invites"
		/>
	);
}
