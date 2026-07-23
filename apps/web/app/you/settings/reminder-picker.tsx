"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { setCheckinReminderPreference } from "./actions";
import {
	REMINDER_CADENCES,
	type CheckinReminderSetting,
	type ReminderCadence,
} from "./reminder";

const CADENCE_LABELS: Record<ReminderCadence, string> = {
	daily: "Daily",
	weekly: "Weekly",
};

const CADENCE_DESCRIPTIONS: Record<ReminderCadence, string> = {
	daily: "A gentle nudge on any day you haven't checked in.",
	weekly: "A gentle nudge if a week goes by without a check-in.",
};

/**
 * Check-in reminder preference control: an on/off toggle plus a daily/weekly
 * cadence choice. Same optimistic-update-with-rollback idiom as
 * CadencePicker — each change is applied to local state immediately and
 * reverted if the server action fails. `enabled` and `cadence` are always
 * sent together so the row stays internally consistent.
 */
export function ReminderPicker({ initialSetting }: { initialSetting: CheckinReminderSetting }) {
	const [setting, setSetting] = useState(initialSetting);
	const [isPending, startTransition] = useTransition();

	function commit(next: CheckinReminderSetting) {
		const previous = setting;
		setSetting(next);
		startTransition(async () => {
			const result = await setCheckinReminderPreference(next);
			if (!result.ok) {
				setSetting(previous);
				toast.error("Couldn't update your reminder setting. Try again.");
			}
		});
	}

	function handleToggle(next: boolean) {
		if (next === setting.enabled || isPending) return;
		commit({ ...setting, enabled: next });
	}

	function handleCadence(next: ReminderCadence) {
		if (next === setting.cadence || isPending) return;
		commit({ ...setting, cadence: next });
	}

	return (
		<div className="flex flex-col gap-5">
			<div className="flex flex-col gap-2">
				<span className="text-sm font-medium">Reminders</span>
				<div
					className="inline-flex w-fit border-2 border-border"
					role="group"
					aria-label="Check-in reminders on or off"
				>
					<Button
						type="button"
						variant={setting.enabled ? "default" : "ghost"}
						className="rounded-none"
						disabled={isPending}
						aria-pressed={setting.enabled}
						onClick={() => handleToggle(true)}
					>
						On
					</Button>
					<Button
						type="button"
						variant={!setting.enabled ? "default" : "ghost"}
						className="rounded-none border-l-2 border-border"
						disabled={isPending}
						aria-pressed={!setting.enabled}
						onClick={() => handleToggle(false)}
					>
						Off
					</Button>
				</div>
			</div>

			<div className="flex flex-col gap-2">
				<span className="text-sm font-medium">How often</span>
				<div
					className="inline-flex w-fit border-2 border-border"
					role="group"
					aria-label="Check-in reminder cadence"
				>
					{REMINDER_CADENCES.map((option, index) => (
						<Button
							key={option}
							type="button"
							variant={setting.cadence === option ? "default" : "ghost"}
							className={index === 0 ? "rounded-none" : "rounded-none border-l-2 border-border"}
							disabled={isPending || !setting.enabled}
							aria-pressed={setting.cadence === option}
							onClick={() => handleCadence(option)}
						>
							{CADENCE_LABELS[option]}
						</Button>
					))}
				</div>
				<p className="text-xs text-muted-foreground text-balance">
					{setting.enabled
						? CADENCE_DESCRIPTIONS[setting.cadence]
						: "Reminders are off. Turn them on to choose how often."}
				</p>
			</div>
		</div>
	);
}
