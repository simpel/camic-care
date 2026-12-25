"use client";

import { useEffect } from "react";
import { Check } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * A few tappable answers. A tap is the same as saying it.
 *
 * Never the only way on: the composer stays open beside it. Each answer is
 * numbered, and while the set is live pressing that number outside a text field
 * picks it.
 *
 * Once answered it stays as the record of what was offered, with the pick
 * marked. An answer in someone's own words marks nothing.
 */
export function Choices({
	options,
	interactive,
	picked,
	onSelect,
}: {
	options: string[];
	/** Whether this is still the question on the table. */
	interactive: boolean;
	picked: string | null;
	onSelect: (option: string) => void;
}) {
	useEffect(() => {
		if (!interactive) return;
		function handleKeyDown(event: KeyboardEvent) {
			if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest("input, textarea, [contenteditable]")) return;
			const option = options[Number(event.key) - 1];
			if (option) onSelect(option);
		}
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [interactive, options, onSelect]);

	if (options.length === 0) return null;

	return (
		<div data-component="Choices" className="flex flex-col items-start gap-1.5" role="group">
			{options.map((option, index) => (
				<Button
					key={option}
					type="button"
					variant="outline"
					size="sm"
					className={cn(
						"h-auto max-w-full justify-start gap-2.5 py-1.5 pr-3 pl-1.5 text-left whitespace-normal",
						// Not `disabled`: an answered set is a record, not a form.
						!interactive && "pointer-events-none",
						!interactive && option !== picked && "opacity-60"
					)}
					aria-disabled={!interactive}
					aria-pressed={picked === null ? undefined : option === picked}
					aria-keyshortcuts={interactive ? String(index + 1) : undefined}
					onClick={() => interactive && onSelect(option)}
				>
					<span
						aria-hidden
						className="flex size-6 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground"
					>
						{option === picked ? <Check className="size-3.5" /> : index + 1}
					</span>
					{option}
				</Button>
			))}
		</div>
	);
}
