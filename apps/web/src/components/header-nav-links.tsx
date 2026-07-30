"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarCheck, LineChart, Menu, MessagesSquare, Plus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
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
import { APP_NAME } from "@/lib/app-name";
import { PAID_PLAN_NAME } from "@/lib/pricing";
import { AccountMenu } from "./account-menu";

/** Primary destinations in the drawer when logged in. */
const PRIMARY_LINKS = [
	{ href: "/you/sessions", label: "Sessions", icon: MessagesSquare },
	{ href: "/you/check-ins", label: "Check-ins", icon: CalendarCheck },
	{ href: "/you/insights", label: "Insights", icon: LineChart },
] as const;

/** Lower-hierarchy group under the primary links. */
const SECONDARY_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
] as const;

/** Content-management admin links. */
const CONTENT_ADMIN_LINKS = [
	{ href: "/admin/techniques", label: "Techniques" },
	{ href: "/admin/schools", label: "Schools" },
	{ href: "/admin/categories", label: "Categories" },
] as const;

/** Operational admin links. */
const ADMIN_LINKS = [
	{ href: "/admin/dashboard", label: "Dashboard" },
	{ href: "/admin/users", label: "Users" },
	{ href: "/admin/invite-codes", label: "Invite codes" },
	{ href: "/admin/statistics", label: "Statistics" },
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
	{ href: "/you/sessions", label: "Sessions", icon: MessagesSquare },
	{ href: "/you/check-ins", label: "Check-ins", icon: CalendarCheck },
	{ href: "/you/insights", label: "Insights", icon: LineChart },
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
 * The hamburger trigger lives in `PageHeader.BreadcrumbActions` alongside
 * the inline links, so it scrolls away with the rest of the header instead
 * of floating over the page content.
 */
export function HeaderNavLinks({ account }: { account: AccountData | null }) {
	const pathname = usePathname();

	return (
		<>
			{account &&
				INLINE_LINKS.map(({ href, label, icon: Icon }) => (
					<PageHeader.BreadcrumbAction key={href} className="hidden sm:inline-flex">
						<Button
							variant="outline"
							render={<Link href={href} aria-current={isCurrent(pathname, href) ? "page" : undefined} />}
							nativeButton={false}
							className="aria-[current=page]:bg-foreground aria-[current=page]:text-background border-background hover:border-muted aria-[current=page]:border-foreground hover:underline"
						>
							<Icon /> {label}
						</Button>
					</PageHeader.BreadcrumbAction>
				))}

			<Sheet>
				<PageHeader.BreadcrumbAction>

					{account ? (
						<SheetTrigger >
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

				</PageHeader.BreadcrumbAction>
				<SheetContent className="flex flex-col gap-0 p-0">
					{account ? (
						<>
							<SheetHeader>
								<SheetTitle>
									<SheetClose nativeButton={false} render={<Link href="/you" />}>
										<WordMark>{APP_NAME}</WordMark>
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
													nativeButton={false}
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
												nativeButton={false}
												render={<Link href="/pricing" className="underline hover:text-foreground" />}
											>
												See plans
											</SheetClose>
										</p>
									)}
								</div>
							</div>

							<div className="mt-auto flex items-center gap-2 p-4">
								<SheetClose nativeButton={false} render={<Link href="/you/session" />} className="flex-1">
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
		</>
	);
}
