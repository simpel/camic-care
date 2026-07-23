"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { setWeeklyCheckinEmailEnabled } from "./actions";

/**
 * On/off control for WeeklyCheckinPreference.enabled — same
 * optimistic-update-with-rollback idiom as OverageToggle
 * (apps/web/app/you/billing/overage-toggle.tsx) and CadencePicker.
 */
export function WeeklyCheckinToggle({ initialEnabled }: { initialEnabled: boolean }) {
	const [enabled, setEnabled] = useState(initialEnabled);
	const [isPending, startTransition] = useTransition();

	function handleChange(next: boolean) {
		if (next === enabled || isPending) return;
		const previous = enabled;
		setEnabled(next);
		startTransition(async () => {
			const result = await setWeeklyCheckinEmailEnabled(next);
			if (!result.ok) {
				setEnabled(previous);
				toast.error("Couldn't update your check-in email setting. Try again.");
			}
		});
	}

	return (
		<div className="flex flex-col gap-2">
			<div className="inline-flex w-fit border-2 border-border" role="group" aria-label="Weekly check-in email">
				<Button
					type="button"
					variant={enabled ? "ghost" : "default"}
					className="rounded-none"
					disabled={isPending}
					aria-pressed={!enabled}
					onClick={() => handleChange(false)}
				>
					Off
				</Button>
				<Button
					type="button"
					variant={enabled ? "default" : "ghost"}
					className="rounded-none border-l-2 border-border"
					disabled={isPending}
					aria-pressed={enabled}
					onClick={() => handleChange(true)}
				>
					On
				</Button>
			</div>
			<p className="text-xs text-muted-foreground text-balance">
				{enabled
					? "A weekly email invites you to pick a 1-10 mood score — one click opens a chat already primed with a reaction to it."
					: "No weekly check-in emails."}
			</p>
		</div>
	);
}
