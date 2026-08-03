import * as React from "react";
import { cn } from "@repo/ui/shadcn/lib/utils";

/** DOM id of the breadcrumb portal target — `BreadcrumbPortal` (#124) portals
 * a page's trail into this node instead of rendering it in place, since the
 * breadcrumb lives in this persistent header, not in the page's own flow. */
export const SITE_HEADER_BREADCRUMB_SLOT_ID = "site-header-breadcrumb-slot";

/**
 * Persistent top bar, mounted once in the root layout so it's on every page —
 * three grid columns: the wordmark (far left) and the menu trigger (far
 * right) are `auto`-sized and pinned to the true viewport edges; the middle
 * `1fr` column holds the breadcrumb trail and inline nav menu (grouped in
 * `SiteHeader.Content`), which centers itself within that column and caps
 * its own width at `container-standard` — the same width-capping convention
 * every page's own body wrapper uses — so its edges land at the same
 * x-position as page content below. Below `lg` the menu hides and the
 * breadcrumb sits directly right of the wordmark; below `sm` the breadcrumb
 * hides too, leaving just the wordmark and the trigger. Fixed, no flow space
 * reserved — page content starts at the very top and scrolls underneath it.
 * The backdrop blur is a flat block with no soft edge of its own, so the
 * background is a vertical gradient — opaque at the top fading to fully
 * transparent at the bottom — to keep it from reading as a hard-edged bar
 * over whatever scrolls beneath. Fixed at `h-16` (not content-sized) so pages
 * that need to clear it can offset by that exact value rather than guessing.
 */
export const SITE_HEADER_HEIGHT = "4rem";

function SiteHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"header">) {
  return (
    <header
      data-slot="site-header"
      className={cn(
        "fixed inset-x-0 top-0 z-10 h-16 overflow-hidden text-accent-foreground",
        className,
      )}
      {...props}
    >
      <div className="relative grid h-full w-full grid-cols-[auto_1fr_auto] items-center">
        {children}
      </div>
    </header>
  );
}

function SiteHeaderBrand({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="site-header-brand"
      className={cn("inline-flex items-center px-6", className)}
      {...props}
    />
  );
}

/** Groups the breadcrumb and menu slots into one row, centered in the grid's
 * middle column and capped at `container-standard` — same convention as
 * every page's body wrapper — so it aligns with page content below. */
function SiteHeaderContent({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="site-header-content"
      className={cn(
        "mx-auto flex min-w-0 w-full container-standard items-center justify-between gap-4 px-6",
        className,
      )}
      {...props}
    />
  );
}

/** Portal target for each page's breadcrumb trail — hidden below `sm`, where
 * there's no room next to the wordmark. */
function SiteHeaderBreadcrumb({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      id={SITE_HEADER_BREADCRUMB_SLOT_ID}
      data-slot="site-header-breadcrumb"
      className={cn("hidden min-w-0 items-center gap-2 sm:flex", className)}
      {...props}
    />
  );
}

/** Inline nav links — hidden below `lg` (the `container-standard` breakpoint), where
 * there isn't room for them alongside the breadcrumb. */
function SiteHeaderMenu({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="site-header-menu"
      className={cn("hidden items-stretch lg:flex", className)}
      {...props}
    />
  );
}

// A single cell inside SiteHeaderMenu (one inline nav link).
function SiteHeaderMenuItem({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="site-header-menu-item"
      className={cn("inline-flex items-center", className)}
      {...props}
    />
  );
}

/** Far-right cell — the hamburger trigger (or logged-out sign-in/get-started
 * buttons) — pinned to the viewport edge, always visible. */
function SiteHeaderMenuTrigger({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="site-header-menu-trigger"
      className={cn("inline-flex items-center px-6", className)}
      {...props}
    />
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
