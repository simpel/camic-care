"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";
import { StartSessionTrigger } from "@/src/features/chat/start-session-trigger";

/**
 * Wraps an inline /library/techniques/* link in an article with a hover/preview card
 * showing the technique's name, a one-line description, and a "Try in a
 * session" trigger that opens the session dialog directly. The trigger is
 * the original inline link itself — hovering previews, clicking still
 * navigates to the full technique page. Data is fetched server-side by
 * `TechniqueLink`; this is only the interactive shell.
 */
export function TechniqueHoverCard({
	slug,
	name,
	description,
	href,
	className,
	loggedIn,
	children,
}: {
	slug: string;
	name: string;
	description: string;
	href: string;
	className?: string;
	loggedIn: boolean;
	children: ReactNode;
}) {
	return (
		<HoverCard>
			<HoverCardTrigger render={<Link href={href} className={className} />}>
				{children}
			</HoverCardTrigger>
			<HoverCardContent className="flex flex-col gap-3">
				<div className="flex flex-col gap-1">
					<span className="font-heading text-sm font-medium text-foreground">
						{name}
					</span>
					<p className="text-sm leading-relaxed text-muted-foreground">
						{description}
					</p>
				</div>
				<StartSessionTrigger
					techniqueSlug={slug}
					loggedIn={loggedIn}
					label="Try in a session"
					size="sm"
					className="self-start"
				/>
			</HoverCardContent>
		</HoverCard>
	);
}
