"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { setSessionInviteEnabled } from "./actions";

/** Stable toast id — see the save-state UI flow in apps/web/CLAUDE.md. */
const TOAST = "session-invite-preference";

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
 * deliberately not offered at onboarding, settings-only). Same
 * optimistic-update-with-rollback idiom as CheckinEmailPicker/CadencePicker.
 */
export function SessionInviteToggle({ initialEnabled }: { initialEnabled: boolean }) {
	const [enabled, setEnabled] = useState(initialEnabled);
	const [isPending, startTransition] = useTransition();

	function handleChange(option: Option) {
		const next = option === "on";
		if (next === enabled || isPending) return;
		const previous = enabled;
		setEnabled(next);
		startTransition(async () => {
			toast.loading("Saving…", { id: TOAST });
			const result = await setSessionInviteEnabled(next);
			if (result.ok) {
				toast.success(`Session invites: ${next ? "on" : "off"}.`, { id: TOAST });
			} else {
				setEnabled(previous);
				toast.error("Couldn't update your session-invite setting. Try again.", { id: TOAST });
			}
		});
	}

	const selected: Option = enabled ? "on" : "off";

	return (
		<div className="flex flex-col gap-2">
			<div className="inline-flex w-fit border-2 border-border" role="group" aria-label="Session invites">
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
