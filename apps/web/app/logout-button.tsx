"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@repo/ui/shadcn/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function LogoutButton({ className }: { className?: string }) {
	const [pending, setPending] = useState(false);

	async function handleLogout() {
		setPending(true);
		try {
			await authClient.signOut();
			// Hard navigation to the public start page so all client-side auth
			// state is cleared with the fresh load.
			window.location.href = "/";
		} catch (err) {
			setPending(false);
			console.error("[logout] sign-out failed", err);
			toast.error("Couldn't sign out. Try again.");
		}
	}

	return (
		<Button variant="ghost" className={className} disabled={pending} onClick={handleLogout}>
			{pending ? "Signing out…" : "Log out"}
		</Button>
	);
}
