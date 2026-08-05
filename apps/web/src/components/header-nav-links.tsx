"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetFooter,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@repo/ui/shadcn/components/ui/sheet";
import { WordMark } from "@repo/ui/components/word-mark";
import { APP_NAME } from "@/lib/app-name";
import type { AccountData } from "./header-nav";
import { AccountMenu } from "./account-menu";

/** Lower-hierarchy group of links in the drawer when logged in. */
const SECONDARY_LINKS = [
	{ href: "/sessions", label: "Sessions" },
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

/** Content-management admin links. */
const CONTENT_ADMIN_LINKS = [
	{ href: "/admin/techniques", label: "Techniques" },
	{ href: "/admin/schools", label: "Schools" },
	{ href: "/admin/areas", label: "Areas" },
] as const;

/** Operational admin links. */
const ADMIN_LINKS = [
	{ href: "/admin/dashboard", label: "Dashboard" },
	{ href: "/admin/users", label: "Users" },
	{ href: "/admin/invite-codes", label: "Invite codes" },
	{ href: "/admin/usage", label: "Usage" },
	{ href: "/admin/billing", label: "Billing" },
] as const;

/** Public links shown in the drawer when logged out. */
const PUBLIC_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

const linkClass =
	"rounded-md px-2 py-2 text-base font-medium text-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground";

const secondaryLinkClass =
	"rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground aria-[current=page]:font-medium";

/** True when `pathname` is `href` itself or a route nested under it, so a
 * link to a section stays marked current on its detail pages too. */
function isCurrent(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`);
}

function SheetLink({
	href,
	label,
	pathname,
	className = linkClass,
	icon: Icon,
}: {
	href: string;
	label: string;
	pathname: string;
	className?: string;
	icon?: LucideIcon;
}) {
	return (
		<SheetClose
			nativeButton={false}
			render={
				<Link
					href={href}
					className={className}
					aria-current={isCurrent(pathname, href) ? "page" : undefined}
				/>
			}
		>
			{Icon ? (
				<span className="flex items-center gap-2">
					<Icon className="size-4" />
					{label}
				</span>
			) : (
				label
			)}
		</SheetClose>
	);
}

/**
 * Inline nav links for logged-in users — renders into `SiteHeader.Menu`
 * (#124), grouped with the breadcrumb and capped at the site's max content
 * width. Check-ins/Insights stay chat-tool-driven rather than pages, but
 * Sessions has its own index again (`/sessions`), reachable from the
 * drawer's `SECONDARY_LINKS` below — this component itself still renders
 * nothing; kept as a named export since `app/layout.tsx` still wires it into
 * the `SiteHeader.Menu` slot alongside the breadcrumb.
 */
export function HeaderNavMenu({ account }: { account: AccountData | null }) {
	if (!account) return null;
	return null;
}

/**
 * The far-right `SiteHeader.MenuTrigger` (#124) — the hamburger trigger and
 * its drawer when logged in, or the sign-in/get-started buttons when logged
 * out. Always visible, at every breakpoint.
 */
export function HeaderNavTrigger({ account }: { account: AccountData | null }) {
	const pathname = usePathname();

	return (
		<Sheet>
			{account ? (
				<SheetTrigger render={<Button variant="ghost" />}>
					<Menu /> Menu
				</SheetTrigger>
			) : (
				<div className="gap-3 flex">
					<Button variant="secondary" render={<Link href="/sign-in" />} nativeButton={false}>
						Sign in
					</Button>
					<Button render={<Link href="/sign-in" />} nativeButton={false}>
						Get started
					</Button>
				</div>
			)}

			<SheetContent className="flex flex-col gap-0 p-0">
				{account ? (
					<>
						<SheetHeader>
							<SheetTitle>
								<SheetClose nativeButton={false} render={<Link href="/" />}>
									<WordMark>{APP_NAME}</WordMark>
								</SheetClose>
							</SheetTitle>
						</SheetHeader>

						<nav className="flex flex-col gap-0.5 px-2 pt-3 pb-2">
							{SECONDARY_LINKS.map((l) => (
								<SheetLink key={l.href} {...l} pathname={pathname} className={secondaryLinkClass} />
							))}
						</nav>

						{account.isAdmin && (
							<div className="relative mx-4 mt-3 rounded-lg border border-border px-2 pt-4 pb-2">
								<span className="absolute -top-2.5 left-3 bg-popover px-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
									Content
								</span>
								<nav className="flex flex-col gap-0.5">
									{CONTENT_ADMIN_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} pathname={pathname} className={secondaryLinkClass} />
									))}
								</nav>
							</div>
						)}

						{account.isAdmin && (
							<div className="relative mx-4 mt-3 rounded-lg border border-border px-2 pt-4 pb-2">
								<span className="absolute -top-2.5 left-3 bg-popover px-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
									Admin
								</span>
								<nav className="flex flex-col gap-0.5">
									{ADMIN_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} pathname={pathname} className={secondaryLinkClass} />
									))}
								</nav>
							</div>
						)}

						<div className="mt-auto p-2">
							<AccountMenu name={account.name} email={account.email} image={account.image} />
						</div>
					</>
				) : (
					<>
						<SheetHeader>
							<SheetTitle>
								<SheetClose nativeButton={false} render={<Link href="/" />}>
									<WordMark>{APP_NAME}</WordMark>
								</SheetClose>
							</SheetTitle>
						</SheetHeader>

						<nav className="flex min-h-0 flex-1 flex-col gap-1 p-2">
							{PUBLIC_LINKS.map((l) => (
								<SheetLink key={l.href} {...l} pathname={pathname} />
							))}
						</nav>

						<SheetFooter>
							<SheetClose
								render={
									<Button render={<Link href="/sign-in" />} nativeButton={false} className="w-full" />
								}
							>
								Get started
							</SheetClose>
							<SheetClose
								render={
									<Button
										variant="secondary"
										render={<Link href="/sign-in" />}
										nativeButton={false}
										className="w-full"
									/>
								}
							>
								Sign in
							</SheetClose>
						</SheetFooter>
					</>
				)}
			</SheetContent>
		</Sheet>
	);
}
