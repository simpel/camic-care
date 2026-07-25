"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/** True on the chat surfaces themselves, which already have their own
 * compose box docked at the bottom and don't need the floating CTA too. */
function isChatSurface(pathname: string): boolean {
	return pathname === "/you/session" || pathname.startsWith("/you/sessions/");
}

/**
 * Persistent CTA shown to authed, paying users on every page except the
 * chat surfaces (see `isChatSurface`) — see `app/layout.tsx` for the
 * paid-entitlement gate this is rendered behind.
 *
 * Visibility is decided client-side via `usePathname()` rather than in the
 * (server) root layout: the root layout is rendered once and reused across
 * client-side navigations that share it, so a server-computed "hide on this
 * path" check there goes stale the moment you navigate between two pages
 * under the same layout (e.g. the dashboard's own "Start new session" nudge
 * into `/you/session`) — the button would keep showing from the previous
 * page instead of reflecting the page you actually landed on.
 *
 * `env(safe-area-inset-bottom)` keeps it clear of iOS home-indicator/gesture
 * areas on top of the fixed offset from the viewport edge. `z-40` sits below
 * the Sheet drawer (`z-50` in `sheet.tsx`) so it doesn't obscure the menu
 * when open.
 */
export function StartSessionButton() {
	const pathname = usePathname();
	if (isChatSurface(pathname)) return null;

	return (
		<div className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 flex justify-end px-4">
			<Button
				size="lg"
				render={<Link href="/you/session" />}
				nativeButton={false}
				className="shadow-lg"
			>
				<MessageCircle /> Start session
			</Button>
		</div>
	);
}
