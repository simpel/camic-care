"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { Shimmer } from "@repo/ui/components/shimmer";
import { cn } from "@repo/ui/shadcn/lib/utils";

import { Heading } from "@repo/ui/components/heading";
import { Card, CardHeader } from "../shadcn/components/ui/card";

/**
 * The shell every card in the chat draws into: a heading, its content and an
 * optional footer link. Cards take plain data and know nothing about messages
 * or tools; where the data came from is the caller's business.
 *
 * `component` lands on the root as `data-component`, so a DOM node traces back
 * to what drew it.
 */
export function ChatCard({
	children,
	component,
	className,
}: {
	children: ReactNode;
	component?: string;
	className?: string;
}) {
	return (
		<Card
			data-component={component}
			className={cn(
				"flex animate-in fade-in-0 slide-in-from-bottom-1 transition-all duration-300",
				className
			)}
		>
			{children}
		</Card>
	);
}

function ChatCardHeader({
	title,
	meta,
	icon,
}: {
	title: ReactNode;
	meta?: ReactNode;
	icon?: ReactNode;
}) {
	return (
		<CardHeader className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
			<div className="flex items-center gap-2.5">
				{icon ? <div className="flex items-center justify-center shrink-0">{icon}</div> : null}
				{typeof title === "string" ? (
					<Heading as="h4" size="h6" className="font-semibold text-foreground tracking-tight">
						{title}
					</Heading>
				) : (
					<div className="text-sm font-semibold text-foreground tracking-tight">{title}</div>
				)}
			</div>
			{meta ? <div className="flex items-center gap-1.5 text-xs text-muted-foreground">{meta}</div> : null}
		</CardHeader>
	);
}

function ChatCardBody({ children }: { children: ReactNode }) {
	return <div className="flex flex-col gap-2 px-(--card-spacing) text-sm">{children}</div>;
}

/** The "nothing here yet" state, a first-class result rather than an error:
 * a new user has no goals, no reports, and not enough data for an insight. */
function ChatCardEmpty({ children }: { children: ReactNode }) {
	return (
		<p className="px-(--card-spacing) py-1 text-sm text-muted-foreground italic">{children}</p>
	);
}

function ChatCardFooter({ href, children }: { href: string; children: ReactNode }) {
	return (
		<div className="flex justify-end px-(--card-spacing) pt-1">
			<Button variant="outline" size="sm" render={<Link href={href} />} nativeButton={false}>
				{children}
			</Button>
		</div>
	);
}

ChatCard.Header = ChatCardHeader;
ChatCard.Body = ChatCardBody;
ChatCard.Empty = ChatCardEmpty;
ChatCard.Footer = ChatCardFooter;

/** Placeholder while a card's data loads. */
export function ChatCardPending({ label }: { label: string }) {
	return (
		<div className="py-1">
			<Shimmer as="span" className="text-xs" duration={1.2}>
				{label}
			</Shimmer>
		</div>
	);
}
