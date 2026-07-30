import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";

function WordMark({ className, ...props }: React.ComponentProps<"span">) {
	return (
		<span
			data-slot="word-mark"
			className={cn("font-wordmark uppercase tracking-[0.75em] text-xl", className)}
			{...props}
		/>
	);
}

export { WordMark };
