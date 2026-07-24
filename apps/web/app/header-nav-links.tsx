"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, MessageCircle } from "lucide-react";
import type { UnifiedSessionListItem } from "@repo/db/queries";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@repo/ui/shadcn/components/ui/sheet";
import { PageHeader } from "@repo/ui/components/page-header";
import { WordMark } from "@repo/ui/components/word-mark";
import { AccountMenu } from "./account-menu";
import { relativeTime } from "@/lib/relative-time";

/** Primary destinations in the drawer when logged in. */
const PRIMARY_LINKS = [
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
] as const;

/** Public links shown in the drawer when logged out. */
const PUBLIC_LINKS = [
	{ href: "/techniques", label: "Techniques" },
	{ href: "/learn", label: "Learn" },
	{ href: "/pricing", label: "Pricing" },
] as const;

/** Prominent logged-in links doubled inline on desktop. */
const INLINE_LINKS = [
	{ href: "/you/sessions", label: "Sessions" },
	{ href: "/you/insights", label: "Insights" },
] as const;

const linkClass =
	"rounded-md px-3 py-2 text-base font-medium text-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground";

const secondaryLinkClass =
	"rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground aria-[current=page]:font-medium";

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
 */
export function HeaderNavLinks({ account }: { account: AccountData | null }) {
	const pathname = usePathname();

	return (
		<>
			{account ? (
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
				))
			) : (
				<PageHeader.BreadcrumbAction>
					<Button variant="outline" render={<Link href="/sign-in" />} nativeButton={false}>
						Sign up
					</Button>
				</PageHeader.BreadcrumbAction>
			)}

			<PageHeader.BreadcrumbAction>
				<Sheet>
					<SheetTrigger render={<Button />}>
						<Menu /> Menu
					</SheetTrigger>
					<SheetContent className="flex flex-col gap-0 p-0">
						{account ? (
							<>
								<SheetHeader className="border-b border-border">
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

								<nav className="flex flex-col gap-0.5 border-t border-border p-2">
									{SECONDARY_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} pathname={pathname} className={secondaryLinkClass} />
									))}
								</nav>

								{account.isAdmin && (
									<nav className="flex flex-col gap-0.5 border-t border-border p-2">
										<p className="px-1 py-1 text-xs font-medium text-muted-foreground">
											Admin
										</p>
										{ADMIN_LINKS.map((l) => (
											<SheetLink key={l.href} {...l} pathname={pathname} className={secondaryLinkClass} />
										))}
									</nav>
								)}

								<div className="flex min-h-0 flex-1 flex-col border-t border-border">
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
														className="flex flex-col gap-0.5 rounded-md px-2 py-2 hover:bg-accent hover:text-accent-foreground"
													>
														<span className="truncate text-sm font-medium">
															{s.title}
														</span>
														<span className="text-xs text-muted-foreground">
															{relativeTime(s.date)}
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
												Session history is part of Deep Analytics.{" "}
												<SheetClose
													render={<Link href="/pricing" className="underline hover:text-foreground" />}
												>
													See plans
												</SheetClose>
											</p>
										)}
									</div>
								</div>

								<div className="mt-auto flex flex-col gap-3 border-t border-border p-3">
									<SheetClose render={<Link href="/you/session" />}>
										<Button className="w-full">
											<MessageCircle /> Start new session
										</Button>
									</SheetClose>
									<AccountMenu name={account.name} email={account.email} image={account.image} />
								</div>
							</>
						) : (
							<>
								<div className="flex flex-col gap-2 p-3">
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
								</div>
								<div className="border-t border-border" />
								<nav className="flex flex-col gap-1 p-2">
									{PUBLIC_LINKS.map((l) => (
										<SheetLink key={l.href} {...l} pathname={pathname} />
									))}
								</nav>
							</>
						)}
					</SheetContent>
				</Sheet>
			</PageHeader.BreadcrumbAction>
		</>
	);
}
