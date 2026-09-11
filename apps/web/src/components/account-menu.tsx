"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Check, CreditCard, LogOut, Monitor, Moon, NotebookText, Settings, Sun, SunMoon, User, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/shadcn/components/ui/avatar";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { FeedbackDialog } from "./feedback-dialog";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@repo/ui/shadcn/components/ui/dropdown-menu";
import { MENU_MAX_HEIGHT, NavMenuSections } from "./nav-menu";
import { UpgradeButton } from "@/src/components/upgrade-button";
import { authClient } from "@/lib/auth-client";
import { MAIN_NAV_LINKS, LIBRARY_NAV_SECTION, ADMIN_NAV_SECTIONS } from "./header-nav-config";

function initials(label: string): string {
	return label
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("");
}

/**
 * The far-right avatar menu — the header's only trigger for logged-in
 * users. Below `lg` (where `SiteHeader.Menu`'s inline nav is hidden) it also
 * carries the Sessions/Library/Admin links so mobile keeps a way to
 * reach them; at `lg`+ those already live in the top nav bar, so this stays
 * account-only there.
 */
export function AccountMenu({
	name,
	email,
	image,
	isAdmin,
	creditsBalance,
	shareFeedbackData,
}: {
	name: string;
	email: string;
	image: string | null;
	isAdmin: boolean;
	creditsBalance: number;
	shareFeedbackData: boolean;
}) {
	const [signingOut, setSigningOut] = useState(false);
	const [mounted, setMounted] = useState(false);
	const [showFeedback, setShowFeedback] = useState(false);
	const { theme, setTheme } = useTheme();
	const pathname = usePathname();

	useEffect(() => {
		setMounted(true);
	}, []);

	function isCurrent(href: string) {
		return pathname === href || pathname.startsWith(`${href}/`);
	}

	async function handleLogout() {
		setSigningOut(true);
		try {
			await authClient.signOut();
			window.location.href = "/";
		} catch (err) {
			setSigningOut(false);
			console.error("[logout] sign-out failed", err);
			toast.error("Couldn't sign out. Try again.");
		}
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button variant="ghost" size="icon" aria-label="Account menu" />
				}
			>
				<Avatar size="lg">
					{image && <AvatarImage src={image} alt="" />}
					<AvatarFallback>{initials(name || email)}</AvatarFallback>
				</Avatar>
			</DropdownMenuTrigger>
			{/* Capped against the viewport, not just a fixed width: at `w-64` the
			    credits row below had to fit "N credits left" plus two buttons in
			    256px, and since the popup is `overflow-x-hidden` the Upgrade button
			    was simply cut off with no way to reach it. */}
			<DropdownMenuContent
				side="bottom"
				align="end"
				className="w-[min(20rem,calc(100vw-1.5rem))]"
			>
				<div className="px-2 py-1.5">
					<span className="block truncate text-sm font-medium">{name}</span>
					<span className="block truncate text-xs text-muted-foreground">{email}</span>
				</div>

				<DropdownMenuSeparator />

				{/* Stacked below `sm`, one row above it. Two buttons alongside the
				    credit count never fit a menu this narrow, and the count itself
				    was wrapping to three lines to make room. */}
				<div className="flex flex-col gap-2 px-2 py-1.5 sm:flex-row sm:items-center sm:justify-between">
					<span className="text-sm whitespace-nowrap text-muted-foreground">
						{creditsBalance} credit{creditsBalance === 1 ? "" : "s"} left
					</span>
					<div className="flex items-center gap-2">
						{/* Larger screens keep the fixed FeedbackFloatingButton instead — this
						    is only here because that button hides on mobile to stay clear of
						    the composer. */}

						<UpgradeButton size="sm" className="flex-1" />
					</div>
				</div>

        <DropdownMenuSeparator />




				<DropdownMenuGroup className="lg:hidden">
					<DropdownMenuLabel>Menu</DropdownMenuLabel>
					{MAIN_NAV_LINKS.map((l) => (
						<DropdownMenuItem
							key={l.key}
							render={<Link href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined} />}
							className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
						>
							{l.label}
						</DropdownMenuItem>
					))}
					<DropdownMenuSub>
						<DropdownMenuSubTrigger>
							{LIBRARY_NAV_SECTION.title}
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent>
							{LIBRARY_NAV_SECTION.items.map((l) => (
								<DropdownMenuItem
									key={l.href}
									render={<Link href={l.href} aria-current={isCurrent(l.href) ? "page" : undefined} />}
									className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
								>
									{l.label}
								</DropdownMenuItem>
							))}
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				</DropdownMenuGroup>

				{isAdmin && (
					<>
						<DropdownMenuSeparator className="lg:hidden" />
						<div className="lg:hidden">
							{/* One "Admin" submenu carrying every admin page as labelled
							    groups — the same `NavMenuSections` rows the standalone admin
							    menu renders. It used to be one submenu per section, which put
							    four section titles in this menu's top level and duplicated the
							    item markup; the submenu popup is capped at
							    `--available-height` and scrolls, so all 15 pages fit here. */}
							<DropdownMenuSub>
								<DropdownMenuSubTrigger>Admin</DropdownMenuSubTrigger>
								<DropdownMenuSubContent className={`w-56 ${MENU_MAX_HEIGHT}`}>
									<NavMenuSections sections={ADMIN_NAV_SECTIONS} />
								</DropdownMenuSubContent>
							</DropdownMenuSub>
						</div>
					</>
				)}

				<DropdownMenuSeparator className="lg:hidden" />

				<DropdownMenuGroup>
					<DropdownMenuLabel>Account</DropdownMenuLabel>
					<DropdownMenuItem
						render={<Link href="/account/profile" aria-current={pathname === "/profile" ? "page" : undefined} />}
						className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
					>
						<User /> Profile
					</DropdownMenuItem>
					<DropdownMenuItem
						render={
							<Link href="/account/about-you" aria-current={pathname === "/about-you" ? "page" : undefined} />
						}
						className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
					>
						<NotebookText /> About you
					</DropdownMenuItem>
					<DropdownMenuItem
						render={
							<Link
								href="/account/settings"
								aria-current={pathname.startsWith("/profile/settings") ? "page" : undefined}
							/>
						}
						className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
					>
						<Settings /> Settings
					</DropdownMenuItem>
					<DropdownMenuItem
						render={
							<Link
								href="/account/billing"
								aria-current={pathname.startsWith("/profile/billing") ? "page" : undefined}
							/>
						}
						className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
					>
						<CreditCard /> Billing
					</DropdownMenuItem>
					<DropdownMenuSub>
						<DropdownMenuSubTrigger>
							<SunMoon /> Theme
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent className="w-36">
							<DropdownMenuItem onClick={() => setTheme("light")} className="justify-between">
								<span className="flex items-center gap-2">
									<Sun className="size-4" /> Light
								</span>
								{mounted && theme === "light" && <Check className="size-4" />}
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => setTheme("dark")} className="justify-between">
								<span className="flex items-center gap-2">
									<Moon className="size-4" /> Dark
								</span>
								{mounted && theme === "dark" && <Check className="size-4" />}
							</DropdownMenuItem>
							<DropdownMenuItem onClick={() => setTheme("system")} className="justify-between">
								<span className="flex items-center gap-2">
									<Monitor className="size-4" /> System
								</span>
								{mounted && theme === "system" && <Check className="size-4" />}
							</DropdownMenuItem>
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				</DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => setShowFeedback(true)}

        >


          <MessageSquare />

          Feedback
        </DropdownMenuItem>
				<DropdownMenuSeparator />
				<DropdownMenuItem disabled={signingOut} onClick={handleLogout}>
					<LogOut />
					{signingOut ? "Signing out…" : "Log out"}
        </DropdownMenuItem>


      </DropdownMenuContent>

			<FeedbackDialog open={showFeedback} onOpenChange={setShowFeedback} defaultShareData={shareFeedbackData} />
		</DropdownMenu>
	);
}
