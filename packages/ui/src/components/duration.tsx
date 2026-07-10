import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Badge } from "../shadcn/components/ui/badge";

function Duration({
	minutes,
	className,
	...props
}: { minutes: number } & Omit<React.ComponentProps<"span">, "children">) {
	return (
		<Badge data-slot="duration" className={cn("text-sm bg-accent-foreground/20 text-foreground py-3", className)} {...props}>
			About {minutes} min
		</Badge>
	);
}

export { Duration };
