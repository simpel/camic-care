/** Toplevel nav links when logged in — also duplicated into `AccountMenu`'s
 * mobile section below `lg`. */
export const SECONDARY_LINKS = [
	{ href: "/sessions", label: "Sessions" },
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

/** Content-management admin links, grouped under the "Admin" toplevel item. */
export const CONTENT_ADMIN_LINKS = [
	{ href: "/admin/techniques", label: "Techniques" },
	{ href: "/admin/schools", label: "Schools" },
	{ href: "/admin/areas", label: "Areas" },
] as const;

/** Operational admin links, grouped under the "Admin" toplevel item. */
export const ADMIN_LINKS = [
	{ href: "/admin/dashboard", label: "Dashboard" },
	{ href: "/admin/users", label: "Users" },
	{ href: "/admin/waitinglist", label: "Waiting list" },
	{ href: "/admin/usage", label: "Usage" },
	{ href: "/admin/billing", label: "Billing" },
	{ href: "/admin/feedback", label: "Feedback" },
] as const;

export const mobileNavLinkClass =
	"rounded-xl px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground aria-[current=page]:font-medium";
