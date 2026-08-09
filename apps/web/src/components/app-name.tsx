import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { APP_NAME } from "@/lib/app-name";

interface AppNameProps extends React.HTMLAttributes<HTMLSpanElement> {
	firstWordClassName?: string;
	restClassName?: string;
}

function AppName({ className, firstWordClassName, restClassName, ...props }: AppNameProps) {
	const [firstWord, ...restWords] = APP_NAME.split(" ");
	const rest = restWords.join(" ");

	return (
		<span className={cn("inline-flex items-center text-foreground", className)} {...props}>
			<span className={cn("font-sans font-bold", firstWordClassName)}>
				{firstWord}
			</span>
			{rest && (
				<span className={cn("font-sans font-normal ml-0.5 text-foreground/80", restClassName)}>
					{rest}
				</span>
			)}
		</span>
	);
}

export { AppName, type AppNameProps };
