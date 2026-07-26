"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Plus } from "lucide-react";
import type { UnifiedSessionListItem } from "@repo/db/queries";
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
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { AccountMenu } from "./account-menu";

/** Primary destinations in the drawer when logged in. */
const PRIMARY_LINKS = [
	{ href: "/check-ins", label: "Check-ins" },
	{ href: "/you/sessions", label: "Sessions" },
	{ href: "/you/insights", label: "Insights" },
] as const;

/** Lower-hierarchy group under the primary links. */
const SECONDARY_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

/** Admin-only links. */
const ADMIN_LINKS = [
	{ href: "/admin/users", label: "Users" },
	{ href: "/admin/techniques", label: "Techniques" },
	{ href: "/admin/schools", label: "Schools" },
	{ href: "/admin/categories", label: "Categories" },
	{ href: "/admin/statistics", label: "Analytics" },
	{ href: "/admin/billing", label: "Billing" },
] as const;

/** Public links shown in the drawer when logged out. */
const PUBLIC_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
	{ href: "/pricing", label: "Pricing" },
] as const;

/** Prominent logged-in links doubled inline on desktop. */
const INLINE_LINKS = [
	{ href: "/check-ins", label: "Check-ins" },
	{ href: "/you/sessions", label: "Sessions" },
	{ href: "/you/insights", label: "Insights" },
] as const;

// px-2 on the link + p-2 on its wrapping <nav> gives a 16px inset on each
// side — the same gutter as the sheet header's p-4, so link text and the
// wordmark line up.
const linkClass =
	"rounded-md px-2 py-2 text-base font-medium text-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground";

const secondaryLinkClass =
	"rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground aria-[current=page]:font-medium";

/** True when `pathname` is `href` itself or a route nested under it, so a
 * link to a section (e.g. `/you/sessions`) stays marked current on its
 * detail pages (`/you/sessions/[slug]`) too. */
function isCurrent(pathname: string, href: string): boolean {
	return pathname === href || pathname.startsWith(`${href}/`);
}

function SheetLink({
	href,
	label,
	pathname,
	className = linkClass,
}: {
	href: string;
	label: string;
	pathname: string;
	className?: string;
}) {
	return (
		<SheetClose
			render={
				<Link
					href={href}
					className={className}
					aria-current={isCurrent(pathname, href) ? "page" : undefined}
				/>
			}
		>
			{label}
		</SheetClose>
	);
}

export type AccountData = {
	name: string;
	email: string;
	image: string | null;
	paid: boolean;
	isAdmin: boolean;
	sessions: UnifiedSessionListItem[];
};

/**
 * Client half of `HeaderNav` — everything that needs `usePathname` to mark
 * the current section active. The server half (`header-nav.tsx`) fetches
 * `account` and passes it down.
 *
 * The hamburger trigger renders as its own fixed-position element (not
 * inside `PageHeader.BreadcrumbActions`) so it stays reachable regardless
 * of scroll position — the header itself scrolls out of view like the
 * rest of the page.
 */
export function HeaderNavLinks({ account }: { account: AccountData | null }) {
	const pathname = usePathname();

	return (
		<>
			{account &&
				INLINE_LINKS.map(({ href, label }) => (
					<PageHeader.BreadcrumbAction key={href} className="hidden sm:inline-flex">
						<Button
							variant="outline"
							render={<Link href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined} />}
							nativeButton={false}
							className="aria-[current=page]:border-accent-foreground/40 aria-[current=page]:bg-accent-foreground/10"
						>
							{label}
						</Button>
					</PageHeader.BreadcrumbAction>
				))}

			<Sheet>
				<div className="fixed top-[calc(1rem+env(safe-area-inset-top))] right-4 z-50">
					<SheetTrigger render={<Button className="shadow-lg" />}>
						<Menu /> Menu
					</SheetTrigger>
				</div>
				<SheetContent className="flex flex-col gap-0 p-0">
					{account ? (
						<>
							<SheetHeader>
								<SheetTitle>
									<SheetClose render={<Link href="/you" />}>
										<WordMark>Therapy</WordMark>
									</SheetClose>
								</SheetTitle>
							</SheetHeader>

							<nav className="flex flex-col gap-1 p-2">
								{PRIMARY_LINKS.map((l) => (
									<SheetLink key={l.href} {...l} pathname={pathname} />
								))}
							</nav>

							<nav className="flex flex-col gap-0.5 px-2 pt-3 pb-2">
								{SECONDARY_LINKS.map((l) => (
									<SheetLink key={l.href} {...l} pathname={pathname} className={secondaryLinkClass} />
								))}
							</nav>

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

							<div className="flex min-h-0 flex-1 flex-col">
								<p className="px-4 pt-3 pb-1 text-xs font-medium text-muted-foreground">
									Recents
								</p>
								<div className="flex-1 overflow-y-auto px-2 pb-2">
									{account.paid ? (
										account.sessions.length > 0 ? (
											account.sessions.map((s) => (
												<SheetClose
													key={`${s.source}-${s.id}`}
													render={
														<Link href={`/you/sessions/${s.slug ?? s.id}`} />
													}
													className="flex items-center rounded-md px-2 py-2 hover:bg-accent hover:text-accent-foreground"
												>
													<span className="truncate text-sm font-medium">
														{s.title}
													</span>
												</SheetClose>
											))
										) : (
											<p className="px-2 py-4 text-sm text-muted-foreground text-balance">
												Nothing here yet — start a conversation to see it show
												up.
											</p>
										)
									) : (
										<p className="px-2 py-4 text-sm text-muted-foreground text-balance">
											Session history is part of {PAID_PLAN_NAME}.{" "}
											<SheetClose
												render={<Link href="/pricing" className="underline hover:text-foreground" />}
											>
												See plans
											</SheetClose>
										</p>
									)}
								</div>
							</div>

							<div className="mt-auto flex items-center gap-2 p-4">
								<SheetClose render={<Link href="/you/session" />} className="flex-1">
									<Button className="w-full">
										<Plus /> New session
									</Button>
								</SheetClose>
								<AccountMenu name={account.name} email={account.email} image={account.image} />
							</div>
						</>
					) : (
						<>
							<SheetHeader>
								<SheetTitle>
									<SheetClose render={<Link href="/" />}>
										<WordMark>Therapy</WordMark>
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
									Sign up
								</SheetClose>
								<SheetClose
									render={
										<Button
											variant="outline"
											render={<Link href="/sign-in" />}
											nativeButton={false}
											className="w-full"
										/>
									}
								>
									Log in
								</SheetClose>
							</SheetFooter>
						</>
					)}
				</SheetContent>
			</Sheet>
		</>
	);
}
