"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, Settings } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/shadcn/components/ui/avatar";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@repo/ui/shadcn/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";

function initials(label: string): string {
	return label
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("");
}

/**
 * The floating avatar in the sessions drawer's footer — opens Settings,
 * Billing, and log out, so those account-level surfaces no longer compete
 * with Sessions/Insights for top billing in the drawer's nav.
 */
export function AccountMenu({
	name,
	email,
	image,
	side = "top",
	align = "start",
}: {
	name: string;
	email: string;
	image: string | null;
	/** Popover placement — defaults to the drawer-footer usage (menu opens
	 * upward). The top bar (#104) passes `side="bottom" align="end"` since it
	 * sits at the top of the screen. */
	side?: "top" | "bottom";
	align?: "start" | "end";
}) {
	const [signingOut, setSigningOut] = useState(false);
	const pathname = usePathname();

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
					<Button
						variant="ghost"
						className="h-auto w-full justify-start gap-3 rounded-lg px-2 py-2"
						aria-label="Account menu"
					/>
				}
			>
				<Avatar>
					{image && <AvatarImage src={image} alt="" />}
					<AvatarFallback>{initials(name || email)}</AvatarFallback>
				</Avatar>
				<span className="min-w-0 flex-1 text-left">
					<span className="block truncate text-sm font-medium">{name}</span>
					<span className="block truncate text-xs text-muted-foreground">{email}</span>
				</span>
			</DropdownMenuTrigger>
			<DropdownMenuContent side={side} align={align} className="w-48">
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
				<DropdownMenuSeparator />
				<DropdownMenuItem disabled={signingOut} onClick={handleLogout}>
					{signingOut ? "Signing out…" : "Log out"}
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
