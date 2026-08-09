import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Symbol } from "./symbol";
import { AppName } from "./app-name";
import { APP_NAME } from "@/lib/app-name";

interface LogoProps extends React.HTMLAttributes<HTMLDivElement> {
	appNameClassName?: string;
}

/** Symbol + wordmark. */
function Logo({ className, appNameClassName, ...props }: LogoProps) {
	return (
		<div className={cn("flex items-center gap-2", className)} aria-label={APP_NAME} {...props}>
			<Symbol size={46} />
			<AppName className={cn("text-lg", appNameClassName)} />
		</div>
	);
}

export { Logo, AppName, type LogoProps };
