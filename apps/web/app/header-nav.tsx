"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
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
import { LogoutButton } from "./dashboard/logout-button";

/** Primary logged-in destinations (sheet, top group). */
const PRIMARY_LINKS = [
	{ href: "/dashboard", label: "Dashboard" },
	{ href: "/dashboard/sessions", label: "Sessions" },
	{ href: "/dashboard/insights", label: "Insights" },
	{ href: "/dashboard/chat", label: "Chat" },
	{ href: "/dashboard/billing", label: "Billing" },
	{ href: "/dashboard/settings", label: "Settings" },
] as const;

/** Secondary group under the primary links when logged in. */
const SECONDARY_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

/** Public links shown in the sheet when logged out. */
const PUBLIC_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
	{ href: "/pricing", label: "Pricing" },
] as const;

/** Prominent logged-in links doubled inline on desktop. */
const INLINE_LINKS = [
	{ href: "/dashboard/insights", label: "Insights" },
	{ href: "/dashboard/chat", label: "Chat" },
] as const;

const linkClass =
	"rounded-md px-3 py-2 text-base font-medium text-foreground hover:bg-accent hover:text-accent-foreground";

function SheetLink({ href, label }: { href: string; label: string }) {
	return (
		<SheetClose render={<Link href={href} className={linkClass} />}>{label}</SheetClose>
	);
}

/**
 * Auth-aware header nav, rendered inside each page's
 * `<PageHeader.BreadcrumbActions>`. Inline actions (outline, no icons) sit
 * beside a primary hamburger "Menu" button (the one action that keeps its
 * icon). The sheet splits into primary app links + secondary public links
 * when logged in, or sign up / log in + public links when logged out.
 */
export function HeaderNav({ loggedIn }: { loggedIn: boolean }) {
	return (
		<>
			{loggedIn ? (
				INLINE_LINKS.map(({ href, label }) => (
					<PageHeader.BreadcrumbAction key={href} className="hidden sm:inline-flex">
						<Button variant="outline" render={<Link href={href} />} nativeButton={false}>
							{label}
						</Button>
					</PageHeader.BreadcrumbAction>
				))
			) : (
				<PageHeader.BreadcrumbAction>
					<Button variant="outline" render={<Link href="/sign-in" />} nativeButton={false}>
						Sign up
					</Button>
				</PageHeader.BreadcrumbAction>
			)}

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

						{loggedIn ? (
							<>
								<nav className="flex flex-col gap-1 p-2">
									{PRIMARY_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} />
									))}
								</nav>
								<div className="border-t border-border" />
								<nav className="flex flex-col gap-1 p-2">
									{SECONDARY_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} />
									))}
								</nav>
								<div className="mt-auto border-t border-border p-2">
									<LogoutButton className="w-full justify-start" />
								</div>
							</>
						) : (
							<>
								<div className="flex flex-col gap-2 p-3">
									<SheetClose
										render={
											<Link
												href="/sign-in"
												className="flex items-center justify-center rounded-md bg-primary px-3 py-2 text-base font-medium text-primary-foreground hover:opacity-90"
											/>
										}
									>
										Sign up
									</SheetClose>
									<SheetClose
										render={
											<Link
												href="/sign-in"
												className="flex items-center justify-center rounded-md border border-input px-3 py-2 text-base font-medium hover:bg-accent hover:text-accent-foreground"
											/>
										}
									>
										Log in
									</SheetClose>
								</div>
								<div className="border-t border-border" />
								<nav className="flex flex-col gap-1 p-2">
									{PUBLIC_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} />
									))}
								</nav>
							</>
						)}
					</SheetContent>
				</Sheet>
			</PageHeader.BreadcrumbAction>
		</>
	);
}
