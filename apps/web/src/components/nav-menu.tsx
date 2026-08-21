"use client";

import { Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@repo/ui/shadcn/lib/utils";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
} from "@repo/ui/shadcn/components/ui/dropdown-menu";
import { NavigationMenuLink } from "@repo/ui/shadcn/components/ui/navigation-menu";
import { findActiveNavItem, type NavSection } from "./header-nav-config";

/**
 * A menu popup's height cap, with a fallback the bare utility doesn't have.
 *
 * `DropdownMenuContent` is already `max-h-(--available-height)`, which Base UI's
 * positioner sets — but a `var()` with no fallback is *invalid at computed-value
 * time* when the variable is missing, and an invalid `max-height` resolves to
 * `none`. So the one moment the variable isn't set yet is the moment the cap
 * silently disappears and the menu runs off the screen. `100svh` minus the
 * header's height is a floor that can't fail; whichever value is real wins.
 */
export const MENU_MAX_HEIGHT = "max-h-[var(--available-height,calc(100svh-6rem))]";

/**
 * The section-grouped body of a nav dropdown as one **column** — labelled
 * groups, separators between them, one `Link` per page.
 *
 * For a menu that's already open and narrow: the avatar menu's Admin submenu,
 * which is the only way into the admin pages below `lg`. There's no width there
 * to spend on columns, so it scrolls (see `MENU_MAX_HEIGHT`) and that's the
 * honest answer at that size.
 */
export function NavMenuSections({ sections }: { sections: readonly NavSection[] }) {
	const pathname = usePathname() ?? "";
	const activeItem = findActiveNavItem(sections, pathname);

	return (
		<>
			{sections.map((section, sectionIdx) => (
				<Fragment key={section.title || sectionIdx}>
					{sectionIdx > 0 && <DropdownMenuSeparator />}
					<DropdownMenuGroup>
						{section.title && <DropdownMenuLabel>{section.title}</DropdownMenuLabel>}
						{section.items.map((item) => (
							<DropdownMenuItem
								key={item.key}
								render={<Link href={item.href} />}
								aria-current={activeItem?.key === item.key ? "page" : undefined}
								className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
							>
								{item.label}
							</DropdownMenuItem>
						))}
					</DropdownMenuGroup>
				</Fragment>
			))}
		</>
	);
}

/**
 * The same sections laid out as **columns**, one per group, for the site
 * header's Admin panel.
 *
 * This is what solves the admin nav's height. 15 pages in a single column is
 * ~19 rows once the group labels are counted — taller than a laptop viewport,
 * and the surface it has to fit in can't scroll: the header's Base UI
 * `NavigationMenu` popup is sized to `--popup-height` from its own content,
 * inside a viewport that is `overflow-hidden`, so anything past the bottom of
 * the screen is simply unreachable. Four columns makes the same 15 pages as
 * tall as the *largest group* — 7 rows — which fits anywhere, and the grouping
 * becomes visible at a glance instead of something you scroll past.
 *
 * Only rendered from `lg` up, since that's where `SiteHeader.Menu` is; the
 * responsive column counts are there so the panel can't break if that
 * breakpoint ever moves.
 */
export function NavMenuColumns({
	sections,
	className,
}: {
	sections: readonly NavSection[];
	className?: string;
}) {
	const pathname = usePathname() ?? "";
	const activeItem = findActiveNavItem(sections, pathname);

	return (
		<div className={cn("grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2 lg:grid-cols-4", className)}>
			{sections.map((section, sectionIdx) => (
				<div key={section.title || sectionIdx} className="flex min-w-0 flex-col">
					{section.title && (
						<p className="px-2 py-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
							{section.title}
						</p>
					)}
					<div className="flex flex-col gap-0.5">
						{section.items.map((item) => (
							<NavigationMenuLink
								key={item.key}
								render={<Link href={item.href} />}
								data-active={activeItem?.key === item.key || undefined}
							>
								{item.label}
							</NavigationMenuLink>
						))}
					</div>
				</div>
			))}
		</div>
	);
}
