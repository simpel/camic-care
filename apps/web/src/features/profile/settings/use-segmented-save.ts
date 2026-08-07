"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

/**
 * Optimistic-update-with-rollback for a segmented preference control.
 * `T` is the value actually persisted (may carry more than the selected
 * option, e.g. CheckinEmailSetting's enabled+cadence pair); `Option` is
 * the segment key shown/selected in the UI. `toOption`/`fromOption` bridge
 * the two so a rollback restores the full previous `T`, not just the key.
 */
export function useSegmentedSave<T, Option extends string>({
	initial,
	toOption,
	fromOption,
	toastId,
	save,
	successMessage,
	errorMessage,
}: {
	initial: T;
	toOption: (value: T) => Option;
	fromOption: (option: Option, previous: T) => T;
	toastId: string;
	save: (next: T) => Promise<{ ok: boolean }>;
	successMessage: (option: Option) => string;
	errorMessage: string;
}) {
	const [value, setValue] = useState(initial);
	const [isPending, startTransition] = useTransition();
	const selected = toOption(value);

	function handleChange(option: Option) {
		if (option === selected || isPending) return;
		const previous = value;
		const next = fromOption(option, previous);
		setValue(next);
		startTransition(async () => {
			toast.loading("Saving…", { id: toastId });
			const result = await save(next);
			if (result.ok) {
				toast.success(successMessage(option), { id: toastId });
			} else {
				setValue(previous);
				toast.error(errorMessage, { id: toastId });
			}
		});
	}

	return { selected, isPending, handleChange };
}
