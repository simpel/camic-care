"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, Settings, User } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/shadcn/components/ui/avatar";
import { Button } from "@repo/ui/shadcn/components/ui/button";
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
import { SECONDARY_LINKS, CONTENT_ADMIN_LINKS, ADMIN_LINKS, mobileNavLinkClass } from "./header-nav-config";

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
 * carries the Sessions/Techniques/Learn/Admin links so mobile keeps a way to
 * reach them; at `lg`+ those already live in the top nav bar, so this stays
 * account-only there.
 */
export function AccountMenu({
	name,
	email,
	image,
	isAdmin,
	creditsBalance,
}: {
	name: string;
	email: string;
	image: string | null;
	isAdmin: boolean;
	creditsBalance: number;
}) {
	const [signingOut, setSigningOut] = useState(false);
	const pathname = usePathname();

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
					<Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu" />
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
					<UpgradeButton size="sm" variant="secondary" />
				</div>

				<DropdownMenuSeparator />

				<DropdownMenuGroup className="lg:hidden">
					<DropdownMenuLabel>Menu</DropdownMenuLabel>
					<nav className="flex flex-col gap-0.5" aria-label="Site">
						{SECONDARY_LINKS.map((l) => (
							<Link
								key={l.href}
								href={l.href}
								className={mobileNavLinkClass}
								aria-current={isCurrent(l.href) ? "page" : undefined}
							>
								{l.label}
							</Link>
						))}
					</nav>
				</DropdownMenuGroup>

				{isAdmin && (
					<>
						<DropdownMenuSeparator className="lg:hidden" />
						<div className="lg:hidden">
							<DropdownMenuSub>
								<DropdownMenuSubTrigger>Content</DropdownMenuSubTrigger>
								<DropdownMenuSubContent>
									{CONTENT_ADMIN_LINKS.map((l) => (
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
							<DropdownMenuSub>
								<DropdownMenuSubTrigger>Admin</DropdownMenuSubTrigger>
								<DropdownMenuSubContent>
									{ADMIN_LINKS.map((l) => (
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
						</div>
					</>
				)}

				<DropdownMenuSeparator className="lg:hidden" />

				<DropdownMenuGroup>
					<DropdownMenuLabel>Account</DropdownMenuLabel>
					<DropdownMenuItem
						render={<Link href="/profile" aria-current={pathname === "/profile" ? "page" : undefined} />}
						className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
					>
						<User /> Profile
					</DropdownMenuItem>
					<DropdownMenuItem
						render={
							<Link
								href="/profile/settings"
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
								href="/profile/billing"
								aria-current={pathname.startsWith("/profile/billing") ? "page" : undefined}
							/>
						}
						className="aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
					>
						<CreditCard /> Billing
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuItem disabled={signingOut} onClick={handleLogout}>
					{signingOut ? "Signing out…" : "Log out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
