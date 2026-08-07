"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	NavigationMenu,
	NavigationMenuContent,
	NavigationMenuItem,
	NavigationMenuLink,
	NavigationMenuList,
	NavigationMenuTrigger,
	navigationMenuTriggerStyle,
} from "@repo/ui/shadcn/components/ui/navigation-menu";
import type { AccountData } from "./header-nav";
import { AccountMenu } from "./account-menu";
import { SECONDARY_LINKS, CONTENT_ADMIN_LINKS, ADMIN_LINKS } from "./header-nav-config";

/** True when `pathname` is `href` itself or a route nested under it, so a
 * link to a section stays marked current on its detail pages too. */
function isCurrent(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The centered `SiteHeader.Menu` slot (#124) — toplevel inline nav for
 * logged-in users, hidden below `lg`. Sessions/Techniques/Learn are plain
 * links; Admin (admin-only) opens a dropdown grouping the content-management
 * and operational admin links. Mobile reaches the same links via
 * `AccountMenu` instead, since this slot is hidden there.
 */
export function HeaderNavMenu({ account }: { account: AccountData | null }) {
	const pathname = usePathname();
	if (!account) return null;

	return (
		<NavigationMenu>
			<NavigationMenuList>
				{SECONDARY_LINKS.map((l) => (
					<NavigationMenuItem key={l.href}>
						<NavigationMenuLink
							render={<Link href={l.href} />}
							className={navigationMenuTriggerStyle()}
							data-active={isCurrent(pathname, l.href) || undefined}
						>
							{l.label}
						</NavigationMenuLink>
					</NavigationMenuItem>
				))}

				{account.isAdmin && (
					<NavigationMenuItem>
						<NavigationMenuTrigger>Admin</NavigationMenuTrigger>
						<NavigationMenuContent>
							<div className="flex w-56 flex-col gap-3 p-1">
								<div>
									<p className="px-2 py-1 text-xs text-muted-foreground">Content</p>
									<div className="flex flex-col gap-0.5">
										{CONTENT_ADMIN_LINKS.map((l) => (
											<NavigationMenuLink
												key={l.href}
												render={<Link href={l.href} />}
												data-active={isCurrent(pathname, l.href) || undefined}
											>
												{l.label}
											</NavigationMenuLink>
										))}
									</div>
								</div>
								<div>
									<p className="px-2 py-1 text-xs text-muted-foreground">Admin</p>
									<div className="flex flex-col gap-0.5">
										{ADMIN_LINKS.map((l) => (
											<NavigationMenuLink
												key={l.href}
												render={<Link href={l.href} />}
												data-active={isCurrent(pathname, l.href) || undefined}
											>
												{l.label}
											</NavigationMenuLink>
										))}
									</div>
								</div>
							</div>
						</NavigationMenuContent>
					</NavigationMenuItem>
				)}
			</NavigationMenuList>
		</NavigationMenu>
	);
}

/**
 * The far-right `SiteHeader.MenuTrigger` (#124) — the avatar menu when
 * logged in, or the sign-in/get-started buttons when logged out. Always
 * visible, at every breakpoint.
 */
export function HeaderNavTrigger({ account }: { account: AccountData | null }) {
	if (!account) {
		return (
			<div className="gap-3 flex">
				<Button variant="secondary" render={<Link href="/sign-in" />} nativeButton={false}>
					Sign in
				</Button>
				<Button render={<Link href="/waitlist" />} nativeButton={false}>
					Get invite
				</Button>
			</div>
		);
	}

	return (
		<AccountMenu
			name={account.name}
			email={account.email}
			image={account.image}
			isAdmin={account.isAdmin}
			creditsBalance={account.creditsBalance}
			shareFeedbackData={account.shareFeedbackData}
		/>
	);
}
