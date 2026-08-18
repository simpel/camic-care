import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** DOM id of the breadcrumb portal target — `BreadcrumbPortal` (#124) portals
 * a page's trail into this node instead of rendering it in place, since the
 * breadcrumb lives in this persistent header, not in the page's own flow. */
export const SITE_HEADER_BREADCRUMB_SLOT_ID = "site-header-breadcrumb-slot";

/**
 * Persistent top bar, mounted once in the root layout so it's on every page —
 * the wordmark (far left) and the menu trigger (far right) are pinned to the
 * true viewport edges, while `SiteHeader.Content` (holding the breadcrumb trail
 * and inline nav menu) centers itself perfectly relative to the entire screen viewport
 * and caps its width at `container-standard` — the same width-capping convention
 * every page's own body wrapper uses — so its edges land at the same
 * x-position as page content below. Below `lg` the menu hides and the
 * breadcrumb sits directly right of the wordmark; below `sm` the breadcrumb
 * hides too, leaving just the wordmark and the trigger. Fixed, no flow space
 * reserved — page content starts at the very top and scrolls underneath it.
 * Fixed at `h-16` (not content-sized) so pages that need to clear it can offset
 * by that exact value rather than guessing.
 */


function SiteHeader({
	className,
	children,
	...props
}: React.ComponentProps<"header">) {
	return (
		<header
			data-slot="site-header"
			// will-change-transform: forces this fixed header onto its own
			// compositing layer, so iOS Safari can't desync its painted
			// position from its actual fixed position during the frequent
			// scroll adjustments a streaming chat transcript makes.
			className={cn(
				"fixed inset-x-0 top-0 z-10 h-16 overflow-hidden text-accent-foreground empty:hidden will-change-transform",
				className,
			)}
			{...props}
		>
			<div className="relative grid h-full w-full grid-cols-1 grid-rows-1 items-center empty:hidden">
				{children}
			</div>
		</header>
	);
}

function SiteHeaderBrand({ className, children, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="site-header-brand"
			className={cn(
				"col-start-1 row-start-1 justify-self-start inline-flex items-center px-6 z-10 empty:hidden",
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

/** Groups the breadcrumb and menu slots into one row, perfectly centered relative to the
 * screen viewport and capped at `container-standard` — same convention as
 * every page's body wrapper — so it aligns with page content below. */
function SiteHeaderContent({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="site-header-content"
			className={cn(
				"col-start-1 row-start-1 mx-auto flex h-full min-w-0 w-full container-standard items-center justify-between gap-4 pointer-events-none [&>*]:pointer-events-auto empty:hidden",
				className,
			)}
			style={{
				paddingLeft: "max(1rem, calc(15rem - max(0px, (100vw - 80rem) / 2)))",
				paddingRight: "max(1rem, calc(6rem - max(0px, (100vw - 80rem) / 2)))",
				...props.style,
			}}
			{...props}
		>
			{children}
		</div>
	);
}

/** Portal target for each page's breadcrumb trail — hidden below `sm`, where
 * there's no room next to the wordmark. */
function SiteHeaderBreadcrumb({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			id={SITE_HEADER_BREADCRUMB_SLOT_ID}
			data-slot="site-header-breadcrumb"
			className={cn(
				"hidden h-11 min-w-0 items-center gap-2 sm:flex p-1 px-3 rounded-full border border-border/50 bg-background/70 backdrop-blur-2xl empty:hidden",
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

/** Inline nav links — hidden below `lg` (the `container-standard` breakpoint), where
 * there isn't room for them alongside the breadcrumb. */
function SiteHeaderMenu({ className, children, ...props }: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="site-header-menu"
			className={cn(
				"hidden h-11 items-center gap-2 lg:flex p-1 rounded-full border border-border/50 bg-background/70 backdrop-blur-2xl empty:hidden ml-auto",
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

// A single cell inside SiteHeaderMenu (one inline nav link).
function SiteHeaderMenuItem({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="site-header-menu-item"
			className={cn("inline-flex items-center empty:hidden", className)}
			{...props}
		>
			{children}
		</div>
	);
}

/** Far-right cell — the hamburger trigger (or logged-out sign-in/get-started
 * buttons) — pinned to the viewport edge, always visible. */
function SiteHeaderMenuTrigger({
	className,
	children,
	...props
}: React.ComponentProps<"div">) {
	return (
		<div
			data-slot="site-header-menu-trigger"
			className={cn(
				"col-start-1 row-start-1 justify-self-end inline-flex items-center px-6 z-10 empty:hidden",
				className,
			)}
			{...props}
		>
			{children}
		</div>
	);
}

SiteHeader.Brand = SiteHeaderBrand;
SiteHeader.Content = SiteHeaderContent;
SiteHeader.Breadcrumb = SiteHeaderBreadcrumb;
SiteHeader.Menu = SiteHeaderMenu;
SiteHeader.MenuItem = SiteHeaderMenuItem;
SiteHeader.MenuTrigger = SiteHeaderMenuTrigger;

export {
	SiteHeader,
	SiteHeaderBrand,
	SiteHeaderContent,
	SiteHeaderBreadcrumb,
	SiteHeaderMenu,
	SiteHeaderMenuItem,
	SiteHeaderMenuTrigger,
};
