"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { MessageSquareShare } from "lucide-react";
import {
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@repo/ui/shadcn/components/ui/hover-card";
import { buttonVariants } from "@repo/ui/shadcn/components/ui/button";
import { cn } from "@repo/ui/shadcn/lib/utils";

/**
 * Wraps an inline /library/techniques/* link in an article with a hover/preview card
 * showing the technique's name, a one-line description, and a "Try in a
 * session" button that deep-links into the composer (`/?technique=slug`).
 * The trigger is the original inline link itself — hovering previews, clicking
 * still navigates to the full technique page. Data is fetched server-side by
 * `TechniqueLink`; this is only the interactive shell.
 */
export function TechniqueHoverCard({
	slug,
	name,
	description,
	href,
	className,
	children,
}: {
	slug: string;
	name: string;
	description: string;
	href: string;
	className?: string;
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
				<Link
					href={`/?technique=${encodeURIComponent(slug)}`}
					className={cn(buttonVariants({ size: "sm" }), "self-start")}
				>
					Try in a session
					<MessageSquareShare />
				</Link>
			</HoverCardContent>
		</HoverCard>
	);
}
