"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { OVERAGE_PRICE_LABEL } from "@/lib/pricing";
import { setOverageOptIn } from "./actions";

/**
 * On/off control for BillingAccount.overageOptIn. Optimistically flips,
 * then rolls back and toasts on failure. No shadcn Switch primitive exists
 * in @repo/ui yet (out of scope to add one here), so this is a two-button
 * segmented control instead — same interaction, fits the flat/hard-edged
 * design language.
 */
export function OverageToggle({ initialOptIn }: { initialOptIn: boolean }) {
	const [optIn, setOptIn] = useState(initialOptIn);
	const [isPending, startTransition] = useTransition();

	function handleChange(next: boolean) {
		if (next === optIn || isPending) return;
		const previous = optIn;
		setOptIn(next);
		startTransition(async () => {
			const result = await setOverageOptIn(next);
			if (!result.ok) {
				setOptIn(previous);
				toast.error("Couldn't update your overage setting. Try again.");
			}
		});
	}

	return (
		<div className="flex flex-col gap-2">
			<div className="inline-flex w-fit border-2 border-border" role="group" aria-label="Overage billing">
				<Button
					type="button"
					variant={optIn ? "ghost" : "default"}
					className="rounded-none"
					disabled={isPending}
					aria-pressed={!optIn}
					onClick={() => handleChange(false)}
				>
					Off
				</Button>
				<Button
					type="button"
					variant={optIn ? "default" : "ghost"}
					className="rounded-none border-l-2 border-border"
					disabled={isPending}
					aria-pressed={optIn}
					onClick={() => handleChange(true)}
				>
					On
				</Button>
			</div>
			<p className="text-xs text-muted-foreground text-balance">
				Currently {optIn ? "on" : "off"} &mdash;{" "}
				{optIn
					? `usage beyond your included AI usage bills automatically at ${OVERAGE_PRICE_LABEL.toLowerCase()}.`
					: "AI features pause once your included AI usage runs out, until the period resets."}
			</p>
		</div>
	);
}
