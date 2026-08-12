import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Symbol } from "./symbol";
import { AppName } from "./app-name";
import { APP_NAME } from "@/lib/app-name";

interface LogoProps extends React.HTMLAttributes<HTMLDivElement> {
	appNameClassName?: string;
}

/** Symbol + wordmark — the wordmark drops below `sm`, leaving the symbol alone. */
function Logo({ className, appNameClassName, ...props }: LogoProps) {
	return (
		<div className={cn("flex items-center gap-2", className)} aria-label={APP_NAME} {...props}>
			<Symbol size={46} />
			{/* On phones the brand cell and the far-right trigger cell share one
			    grid row in `SiteHeader`, and the wordmark runs straight under the
			    sign-in / waitlist buttons — so below `sm` only the symbol shows.
			    The `aria-label` above still names the mark for screen readers. */}
			<AppName className={cn("hidden text-lg sm:inline-flex", appNameClassName)} />
		</div>
	);
}

export { Logo, AppName, type LogoProps };
