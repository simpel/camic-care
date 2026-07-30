"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { setCheckinEmailPreference } from "./actions";
import {
	CHECKIN_EMAIL_CADENCES,
	type CheckinEmailCadence,
	type CheckinEmailSetting,
} from "./checkin-email";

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

/** Stable toast id — see the save-state UI flow in apps/web/CLAUDE.md. */
const TOAST = "checkin-email-preference";

function settingToOption(setting: CheckinEmailSetting): Option {
	return setting.enabled ? setting.cadence : "off";
}

function optionToSetting(option: Option, previous: CheckinEmailSetting): CheckinEmailSetting {
	if (option === "off") return { ...previous, enabled: false };
	return { enabled: true, cadence: option };
}

/**
 * Check-in email preference control: a single Off/Daily/Weekly segmented
 * choice backing CheckinEmailPreference's `enabled` + `cadence` pair. Same
 * optimistic-update-with-rollback idiom as CadencePicker: each change is
 * applied to local state immediately and reverted if the server action
 * fails.
 */
export function CheckinEmailPicker({ initialSetting }: { initialSetting: CheckinEmailSetting }) {
	const [setting, setSetting] = useState(initialSetting);
	const [isPending, startTransition] = useTransition();

	function handleChange(option: Option) {
		const current = settingToOption(setting);
		if (option === current || isPending) return;
		const previous = setting;
		const next = optionToSetting(option, previous);
		setSetting(next);
		startTransition(async () => {
			toast.loading("Saving…", { id: TOAST });
			const result = await setCheckinEmailPreference(next);
			if (result.ok) {
				toast.success(`Check-in emails: ${LABELS[option].toLowerCase()}.`, { id: TOAST });
			} else {
				setSetting(previous);
				toast.error("Couldn't update your check-in email setting. Try again.", { id: TOAST });
			}
		});
	}

	const selected = settingToOption(setting);

	return (
		<div className="flex flex-col gap-2">
			<div
				className="inline-flex w-fit border-2 border-border"
				role="group"
				aria-label="Check-in email cadence"
			>
				{OPTIONS.map((option, index) => (
					<Button
						key={option}
						type="button"
						variant={selected === option ? "default" : "ghost"}
						className={index === 0 ? "rounded-none" : "rounded-none border-l-2 border-border"}
						disabled={isPending}
						aria-pressed={selected === option}
						onClick={() => handleChange(option)}
					>
						{isPending && selected === option && (
							<Loader2 className="size-4 animate-spin" aria-hidden />
						)}
						{LABELS[option]}
					</Button>
				))}
			</div>
			<p className="text-xs text-muted-foreground text-balance">{DESCRIPTIONS[selected]}</p>
		</div>
	);
}
