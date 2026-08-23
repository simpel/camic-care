"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
import { MAIN_NAV_LINKS, LIBRARY_NAV_SECTION, ADMIN_NAV_SECTIONS } from "./header-nav-config";
import { NavMenuColumns } from "./nav-menu";
import { triggerMainNavAction } from "./header-nav-actions";

/** True when `pathname` is `href` itself or a route nested under it, so a
 * link to a section stays marked current on its detail pages too. */
function isCurrent(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The centered `SiteHeader.Menu` slot (#124) — toplevel inline nav for
 * logged-in users, hidden below `lg`. Sessions and Insights are visible
 * main-menu links; Library is a folded dropdown submenu; Admin
 * (admin-only) opens a dropdown grouping admin links.
 */
export function HeaderNavMenu({ account }: { account: AccountData | null }) {
	const pathname = usePathname();
	const router = useRouter();
	if (!account) return null;

	const isLibraryActive = LIBRARY_NAV_SECTION.items.some((item) => isCurrent(pathname, item.href));
	const isAdminActive = ADMIN_NAV_SECTIONS.some((section) =>
		section.items.some((item) => isCurrent(pathname, item.href)),
	);

	return (
		// `align="end"`: one positioner serves every trigger in this list, and both
		// triggers that own a popup sit at the right of the header. Start-aligned,
		// the wide Admin panel would open into the few hundred pixels between the
		// trigger and the window edge and get clamped to `--available-width`.
		<NavigationMenu align="end">
			<NavigationMenuList>
				{MAIN_NAV_LINKS.map((l) => (
					<NavigationMenuItem key={l.key}>
						<NavigationMenuLink
							render={<button type="button" onClick={() => triggerMainNavAction(router, l.key)} />}
							className={navigationMenuTriggerStyle()}
						>
							{l.label}
						</NavigationMenuLink>
					</NavigationMenuItem>
				))}

				<NavigationMenuItem>
					<NavigationMenuTrigger data-active={isLibraryActive || undefined}>
						Library
					</NavigationMenuTrigger>
					<NavigationMenuContent>
						<div className="flex w-56 flex-col gap-3 p-1">
							<div>
								{LIBRARY_NAV_SECTION.title && (
									<p className="px-2 py-1 text-xs text-muted-foreground">{LIBRARY_NAV_SECTION.title}</p>
								)}
								<div className="flex flex-col gap-0.5">
									{LIBRARY_NAV_SECTION.items.map((l) => (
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

				{account.isAdmin && (
					<NavigationMenuItem>
						<NavigationMenuTrigger data-active={isAdminActive || undefined}>
							Admin
						</NavigationMenuTrigger>
						<NavigationMenuContent>
							{/* Columns, not a 15-row column: this popup is sized to its own
							    content (`--popup-height`) inside an `overflow-hidden`
							    viewport, so a list taller than the viewport has nowhere to
							    go — it just runs off the bottom of the screen. Four groups
							    across makes it as tall as the largest group. */}
							<NavMenuColumns
								className="w-[42rem] max-w-[calc(100vw-2rem)] p-1"
								sections={ADMIN_NAV_SECTIONS}
							/>
						</NavigationMenuContent>
					</NavigationMenuItem>
				)}
			</NavigationMenuList>
		</NavigationMenu>
	);
}

/**
 * The far-right `SiteHeader.MenuTrigger` (#124) — the avatar menu when
 * logged in, or the sign-in/get-started buttons when logged out. The
 * "Sign in" button is hidden below `sm`: on mobile it's reached via the
 * text link in `SiteFooter` instead, to keep the header uncluttered.
 */
export function HeaderNavTrigger({ account }: { account: AccountData | null }) {
	if (!account) {
		return (
			<div className="gap-3 flex">
				<Button
					variant="secondary"
					render={<Link href="/sign-in" />}
					nativeButton={false}
					className="hidden sm:inline-flex"
				>
					Sign in
				</Button>
				<Button render={<Link href="/waitlist" />} nativeButton={false}>
Join waitinglist				</Button>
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
