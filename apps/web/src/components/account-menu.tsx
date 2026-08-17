"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
import { UpgradeButton } from "@/src/components/upgrade-button";
import { authClient } from "@/lib/auth-client";
import { MAIN_NAV_LINKS, LIBRARY_NAV_SECTION, ADMIN_NAV_SECTIONS, mobileNavLinkClass } from "./header-nav-config";
import { triggerMainNavAction } from "./header-nav-actions";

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
	const router = useRouter();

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
			<DropdownMenuContent side="bottom" align="end" className="w-64">
				<div className="px-2 py-1.5">
					<span className="block truncate text-sm font-medium">{name}</span>
					<span className="block truncate text-xs text-muted-foreground">{email}</span>
				</div>

				<DropdownMenuSeparator />

				<div className="flex items-center justify-between gap-2 px-2 py-1.5">
					<span className="text-sm text-muted-foreground">
						{creditsBalance} credit{creditsBalance === 1 ? "" : "s"} left
					</span>
					<div className="flex items-center gap-2">
						{/* Larger screens keep the fixed FeedbackFloatingButton instead — this
						    is only here because that button hides on mobile to stay clear of
						    the composer. */}
						<Button size="sm" variant="secondary" className="lg:hidden" onClick={() => setShowFeedback(true)}>
							<MessageSquare /> Feedback
						</Button>
						<UpgradeButton size="sm" />
					</div>
				</div>

				<DropdownMenuSeparator />

				<DropdownMenuGroup className="lg:hidden">
					<DropdownMenuLabel>Menu</DropdownMenuLabel>
					{MAIN_NAV_LINKS.map((l) => (
						<DropdownMenuItem key={l.key} onClick={() => triggerMainNavAction(router, l.key)}>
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
							{ADMIN_NAV_SECTIONS.map((section) => (
								<DropdownMenuSub key={section.title || "admin"}>
									<DropdownMenuSubTrigger>{section.title ?? "Admin"}</DropdownMenuSubTrigger>
									<DropdownMenuSubContent>
										{section.items.map((l) => (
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
							))}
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
				<DropdownMenuItem disabled={signingOut} onClick={handleLogout}>
					<LogOut />
					{signingOut ? "Signing out…" : "Log out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
			<FeedbackDialog open={showFeedback} onOpenChange={setShowFeedback} defaultShareData={shareFeedbackData} />
		</DropdownMenu>
	);
}
