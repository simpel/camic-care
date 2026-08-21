export type NavItem = {
	readonly key: string;
	readonly label: string;
	readonly href: string;
	readonly description?: string;
};

export type NavSection = {
	readonly title?: string;
	readonly items: readonly NavItem[];
};

/** Primary main-menu entries when logged in. Neither is a real route
 * anymore (#? — a session/insights view is always a tool card in the main
 * thread, never a standalone page) — `href` is kept only so both still fit
 * `NavItem`; the consuming nav components dispatch on `key` via
 * `header-nav-actions.ts`'s `triggerMainNavAction` instead of rendering a
 * `Link`. */
export const MAIN_NAV_LINKS: readonly NavItem[] = [
	{ key: "sessions", href: "/sessions", label: "Sessions" },
	{ key: "insights", href: "/insights", label: "Insights" },
] as const;

/** Folded submenu grouping Articles, Techniques, and Exercises under /library. */
export const LIBRARY_NAV_SECTION: NavSection = {
	title: "Library",
	items: [
		{
			key: "articles",
			href: "/library/articles",
			label: "Articles",
			description: "Practical guides & mental health explainers",
		},
		{
			key: "techniques",
			href: "/library/techniques",
			label: "Techniques",
			description: "Library of evidence-based therapeutic techniques",
		},
		{
			key: "exercises",
			href: "/library/exercises",
			label: "Exercises",
			description: "Interactive tools to practice in the moment",
		},
	],
} as const;

/** Backward compatible flat list of secondary links. */
export const SECONDARY_LINKS: readonly NavItem[] = [
	...MAIN_NAV_LINKS,
	...LIBRARY_NAV_SECTION.items,
] as const;

/**
 * Whether a nav item points at the page currently being viewed. Shared by
 * every nav surface (`SideNav`, `NavMenuSections`, `NavMenuColumns`) so "which
 * link is current" can't drift between them. `/admin/dashboard` is excluded from prefix matching
 * because it isn't a parent of the other `/admin/*` pages.
 */
export function isItemActive(pathname: string, href: string): boolean {
	if (pathname === href) return true;
	if (href !== "/" && href !== "/admin/dashboard" && pathname?.startsWith(`${href}/`)) {
		return true;
	}
	return false;
}

/**
 * The one item in `sections` that points at the page being viewed, first match
 * wins — so a nav can never light up two entries at once even if one item's
 * href is a prefix of another's.
 */
export function findActiveNavItem(
	sections: readonly NavSection[],
	pathname: string,
): NavItem | undefined {
	return sections.flatMap((section) => section.items).find((item) => isItemActive(pathname, item.href));
}

/** Admin nav sections — one list behind both surfaces that render them: the
 * siteheader Admin panel from `lg` up, and the avatar menu's Admin submenu
 * below it. Admin pages carry no nav of their own. */
export const ADMIN_NAV_SECTIONS: readonly NavSection[] = [
	{
		title: "Overview",
		items: [
			{ key: "dashboard", href: "/admin/dashboard", label: "Dashboard" },
			{ key: "users", href: "/admin/users", label: "Users" },
			{ key: "waitinglist", href: "/admin/waitinglist", label: "Waiting list" },
			{ key: "feedback", href: "/admin/feedback", label: "Feedback" },
		],
	},
	{
		title: "Operations",
		items: [
			{ key: "operations", href: "/admin/operations", label: "Operations" },
			{ key: "usage", href: "/admin/usage", label: "Usage" },
			{ key: "billing", href: "/admin/billing", label: "Billing" },
			{ key: "models", href: "/admin/models", label: "Models" },
			{ key: "suggestions", href: "/admin/suggestions", label: "Suggestions" },
			{ key: "evals", href: "/admin/evals", label: "Evals" },
		],
	},
	{
		title: "Content",
		items: [
			{ key: "content", href: "/admin/content", label: "Content" },
			{ key: "cues", href: "/admin/cues", label: "Cues" },
			{ key: "images", href: "/admin/images", label: "Images" },
		],
	},
	{
		title: "Taxonomy",
		items: [
			{ key: "schools", href: "/admin/schools", label: "Schools" },
			{ key: "areas", href: "/admin/areas", label: "Areas" },
		],
	},
] as const;

/** Account nav sections — aligned across Account side menu and mobile AccountMenu. */
export const ACCOUNT_NAV_SECTIONS: readonly NavSection[] = [
	{
		title: "Account",
		items: [
			{ key: "profile", href: "/account/profile", label: "Profile" },
			{ key: "about-you", href: "/account/about-you", label: "About you" },
			{ key: "settings", href: "/account/settings", label: "Settings" },
			{ key: "billing", href: "/account/billing", label: "Billing" },
		],
	},
] as const;

/** Operational admin links (backwards compatibility). */
// NOTE: these two index ADMIN_NAV_SECTIONS *positionally*. Append inside an
// existing group when adding an admin page; inserting a new group before index 1
// silently repoints them at the wrong section.
export const ADMIN_LINKS = ADMIN_NAV_SECTIONS[0]!.items;

/** Content-management admin links (backwards compatibility). */
export const CONTENT_ADMIN_LINKS = ADMIN_NAV_SECTIONS[1]!.items;

export const mobileNavLinkClass =
	"rounded-xl px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground aria-[current=page]:font-medium";
