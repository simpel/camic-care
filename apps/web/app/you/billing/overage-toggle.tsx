"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
	DEFAULT_OVERAGE_CAP_CENTS,
	OVERAGE_CAP_CHOICES_CENTS,
	formatCents,
	formatUsageUsd,
	maxPeriodChargeCents,
	usageCapMicroUsd,
} from "@repo/billing/plans";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { OVERAGE_PRICE_LABEL } from "@/lib/pricing";
import { setOverage } from "./actions";

/** Stable toast id — see the save-state UI flow in apps/web/CLAUDE.md. */
const TOAST = "overage-preference";

/**
 * The extra-usage control: off, or on with a spend limit the subscriber picks.
 *
 * Off is the default and stays one click away. Turning it on is deliberately
 * two decisions in one control rather than a bare switch — "yes, bill me for
 * more" without "and no more than this" is an unbounded authorization, and the
 * limit is the thing that makes the answer safe to give. So the limit buttons
 * appear as soon as it's on, the chosen one is what's saved, and the resulting
 * worst-case bill is stated underneath in plain money.
 *
 * No shadcn Switch primitive exists in @repo/ui yet (out of scope to add one
 * here), so this is a segmented control of buttons — same interaction, and it
 * fits the flat/hard-edged design language.
 */
export function OverageToggle({
	initialOptIn,
	initialCapCents,
}: {
	initialOptIn: boolean;
	/** Their saved limit, or null when extra usage is off. */
	initialCapCents: number | null;
}) {
	const [optIn, setOptIn] = useState(initialOptIn);
	const [capCents, setCapCents] = useState(initialCapCents ?? DEFAULT_OVERAGE_CAP_CENTS);
	const [isPending, startTransition] = useTransition();
	/** Which of the two button groups is mid-save, so the spinner lands in the
	 * button that was actually clicked rather than in both groups' selected
	 * option (both change when extra usage is switched on). */
	const [pendingGroup, setPendingGroup] = useState<"optIn" | "cap" | null>(null);

	/** One save path for both controls, so flipping on and changing the limit
	 * can't disagree about what was persisted. Optimistic, rolled back on
	 * failure — a limit the server rejected must not keep showing as saved. */
	function save(group: "optIn" | "cap", next: { optIn: boolean; capCents: number }) {
		if (isPending) return;
		if (next.optIn === optIn && next.capCents === capCents) return;
		const previous = { optIn, capCents };
		setOptIn(next.optIn);
		setCapCents(next.capCents);
		setPendingGroup(group);
		startTransition(async () => {
			toast.loading("Saving…", { id: TOAST });
			const result = await setOverage({
				optIn: next.optIn,
				capCents: next.optIn ? next.capCents : null,
			});
			if (result.ok) {
				toast.success(
					next.optIn
						? `Extra usage on, up to ${formatCents(next.capCents)}.`
						: "Extra usage off.",
					{ id: TOAST },
				);
			} else {
				setOptIn(previous.optIn);
				setCapCents(previous.capCents);
				toast.error("Couldn't update your extra-usage setting. Try again.", { id: TOAST });
			}
			setPendingGroup(null);
		});
	}

	return (
		<div className="flex flex-col gap-3">
			<div className="inline-flex w-fit border-2 border-border" role="group" aria-label="Extra usage">
				<Button
					type="button"
					variant={optIn ? "ghost" : "default"}
					className="rounded-none"
					disabled={isPending}
					aria-pressed={!optIn}
					onClick={() => save("optIn", { optIn: false, capCents })}
				>
					{pendingGroup === "optIn" && !optIn && (
						<Loader2 className="size-4 animate-spin" aria-hidden />
					)}
					Off
				</Button>
				<Button
					type="button"
					variant={optIn ? "default" : "ghost"}
					className="rounded-none border-l-2 border-border"
					disabled={isPending}
					aria-pressed={optIn}
					onClick={() => save("optIn", { optIn: true, capCents })}
				>
					{pendingGroup === "optIn" && optIn && (
						<Loader2 className="size-4 animate-spin" aria-hidden />
					)}
					On
				</Button>
			</div>

			{optIn && (
				<div className="flex flex-col gap-2">
					<p className="text-xs font-medium text-foreground">
						Most you&rsquo;ll be charged for extra usage, per period
					</p>
					<div
						className="inline-flex w-fit border-2 border-border"
						role="group"
						aria-label="Extra usage limit"
					>
						{OVERAGE_CAP_CHOICES_CENTS.map((choice, i) => (
							<Button
								key={choice}
								type="button"
								variant={choice === capCents ? "default" : "ghost"}
								className={i === 0 ? "rounded-none" : "rounded-none border-l-2 border-border"}
								disabled={isPending}
								aria-pressed={choice === capCents}
								onClick={() => save("cap", { optIn: true, capCents: choice })}
							>
								{pendingGroup === "cap" && choice === capCents && (
									<Loader2 className="size-4 animate-spin" aria-hidden />
								)}
								{formatCents(choice)}
							</Button>
						))}
					</div>
				</div>
			)}

			<p className="text-xs text-muted-foreground text-balance">
				{optIn ? (
					<>
						Currently on &mdash; usage beyond your included AI usage bills at{" "}
						{OVERAGE_PRICE_LABEL.toLowerCase()}, up to {formatCents(capCents)} extra. AI features
						pause at {formatUsageUsd(usageCapMicroUsd(capCents))} of usage, so this period can
						never cost more than {formatCents(maxPeriodChargeCents(capCents))}.
					</>
				) : (
					<>
						Currently off &mdash; AI features pause once your included AI usage runs out, until the
						period resets. You&rsquo;ll never be charged more than the plan price.
					</>
				)}
			</p>
		</div>
	);
}
