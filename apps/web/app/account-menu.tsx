"use client";

import { useState } from "react";
import Link from "next/link";
import { CreditCard, Settings } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@repo/ui/shadcn/components/ui/avatar";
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
}: {
	name: string;
	email: string;
	image: string | null;
}) {
	const [signingOut, setSigningOut] = useState(false);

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
					<button
						type="button"
						aria-label="Account menu"
						className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					/>
				}
			>
				<Avatar>
					{image && <AvatarImage src={image} alt="" />}
					<AvatarFallback>{initials(name || email)}</AvatarFallback>
				</Avatar>
			</DropdownMenuTrigger>
			<DropdownMenuContent side="top" align="start" className="w-48">
				<DropdownMenuItem render={<Link href="/you/settings" />}>
					<Settings /> Settings
				</DropdownMenuItem>
				<DropdownMenuItem render={<Link href="/you/billing" />}>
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
