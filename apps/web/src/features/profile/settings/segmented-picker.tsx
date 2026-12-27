"use client";

import { Loader2 } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/shadcn/components/ui/toggle-group";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** Segmented control + helper description, shared by every settings picker. */
export function SegmentedPicker<Option extends string>({
	options,
	labels,
	descriptions,
	selected,
	isPending,
	onChange,
	ariaLabel,
	align = "right",
}: {
	options: readonly Option[];
	labels: Record<Option, string>;
	descriptions: Record<Option, string>;
	selected: Option;
	isPending: boolean;
	onChange: (option: Option) => void;
	ariaLabel: string;
	align?: "left" | "right";
}) {
	return (
		<div className={cn("flex flex-col gap-2", align === "right" ? "items-end text-right" : "items-start text-left")}>
			<ToggleGroup
				variant="outline"
				spacing={0}
				value={[selected]}
				onValueChange={(next) => {
					const option = next[0] as Option | undefined;
					if (option) onChange(option);
				}}
				disabled={isPending}
				aria-label={ariaLabel}
			>
				{options.map((option) => (
					<ToggleGroupItem key={option} value={option}>
						{isPending && selected === option && (
							<Loader2 className="size-4 animate-spin" aria-hidden />
						)}
						{labels[option]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<p className="text-xs text-muted-foreground text-balance">{descriptions[selected]}</p>
		</div>
	);
}
