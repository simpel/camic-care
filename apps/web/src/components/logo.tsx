import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";
import { Symbol } from "./symbol";
import { APP_NAME } from "@/lib/app-name";

/** Symbol + wordmark. `children` is the app name, split on whitespace: the
 * first word renders `font-bold`, the rest `font-thin`. */
function Logo({ children, className, ...props }: React.ComponentProps<"span">) {

	const appNameArray = APP_NAME.split(" ")

	return (<div className="flex items-center gap-2">

		<Symbol size={46} />
		<div className="flex items-center text-foreground">

			<span className="font-sans font-bold text-lg">
				{appNameArray[0]}
			</span>
			<span className="font-sans font-thin text-lg">
				{appNameArray[1]}
			</span>
		</div>
	</div>

	);
}

export { Logo };
