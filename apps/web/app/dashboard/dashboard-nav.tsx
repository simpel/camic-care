"use client";

import Link from "next/link";
import { Menu, MessageCircle, Sparkles } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@repo/ui/shadcn/components/ui/sheet";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { LogoutButton } from "./logout-button";

/** Prominent links surfaced inline on desktop. They also live in the menu,
 *  so they "double" — the hamburger is the complete list. */
const PRIMARY_LINKS = [
	{ href: "/dashboard/insights", label: "Insights", icon: Sparkles },
	{ href: "/dashboard/chat", label: "Chat", icon: MessageCircle },
] as const;

/** Every logged-in destination, for the hamburger menu. */
const MENU_LINKS = [
	{ href: "/dashboard", label: "Dashboard" },
	{ href: "/dashboard/sessions", label: "Sessions" },
	{ href: "/dashboard/insights", label: "Insights" },
	{ href: "/dashboard/chat", label: "Chat" },
	{ href: "/dashboard/billing", label: "Billing" },
	{ href: "/dashboard/settings", label: "Settings" },
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

/**
 * Shared "menu slot" for every logged-in page's header. Rendered *inside*
 * each page's `<PageHeader.BreadcrumbActions>`: a couple of prominent links
 * inline on desktop, plus a primary hamburger button (icon + label) that
 * opens a sheet with the full set of destinations and log out.
 */
export function DashboardNav() {
	return (
		<>
			{PRIMARY_LINKS.map(({ href, label, icon: Icon }) => (
				<PageHeader.BreadcrumbAction key={href} className="hidden sm:inline-flex">
					<Button variant="ghost" render={<Link href={href} />} nativeButton={false}>
						<Icon /> {label}
					</Button>
				</PageHeader.BreadcrumbAction>
			))}

			<PageHeader.BreadcrumbAction>
				<Sheet>
					<SheetTrigger render={<Button />}>
						<Menu /> Menu
					</SheetTrigger>
					<SheetContent className="gap-0">
						<SheetHeader>
							<SheetTitle>
								<WordMark>Therapy</WordMark>
							</SheetTitle>
						</SheetHeader>
						<nav className="flex flex-col gap-1 p-2">
							{MENU_LINKS.map(({ href, label }) => (
								<SheetClose
									key={href}
									render={
										<Link
											href={href}
											className="rounded-md px-3 py-2 text-base font-medium text-foreground hover:bg-accent hover:text-accent-foreground"
										/>
									}
								>
									{label}
								</SheetClose>
							))}
						</nav>
						<div className="mt-auto border-t border-border p-2">
							<LogoutButton className="w-full justify-start" />
						</div>
					</SheetContent>
				</Sheet>
			</PageHeader.BreadcrumbAction>
		</>
	);
}
