"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { ButtonGroup } from "@repo/ui/shadcn/components/ui/button-group";
import {
	STATS_PERIODS,
	STATS_PERIOD_COOKIE,
	STATS_PERIOD_LABELS,
	type StatsPeriod,
} from "@/lib/stats-period";

/** Segmented period control for admin stat tiles. Selection is written to a
 * cookie (read server-side on next render) and mirrored to localStorage so a
 * client-only read can pick it up without waiting on a round trip. */
export function StatsPeriodSelector({ value }: { value: StatsPeriod }) {
	const router = useRouter();
	const [isPending, startTransition] = useTransition();

	function select(period: StatsPeriod) {
		if (period === value) return;
		document.cookie = `${STATS_PERIOD_COOKIE}=${period}; path=/; max-age=31536000; samesite=lax`;
		localStorage.setItem(STATS_PERIOD_COOKIE, period);
		startTransition(() => router.refresh());
	}

	return (
		<ButtonGroup aria-label="Stats period" className={isPending ? "opacity-60" : undefined}>
			{STATS_PERIODS.map((period) => (
				<Button
					key={period}
					type="button"
					variant={period === value ? "default" : "outline"}
					size="sm"
					onClick={() => select(period)}
					aria-pressed={period === value}
				>
					{STATS_PERIOD_LABELS[period]}
				</Button>
			))}
		</ButtonGroup>
	);
}
