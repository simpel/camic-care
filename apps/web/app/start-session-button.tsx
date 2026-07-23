import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * Persistent CTA shown to authed, paying users on every page except the
 * chat surfaces themselves (`/you/session`, `/you/sessions/[slug]`), which
 * already have their own compose box docked at the bottom — see
 * `app/layout.tsx`. `env(safe-area-inset-bottom)` keeps it clear of iOS
 * home-indicator/gesture areas on top of the fixed offset from the viewport
 * edge. `z-40` sits below the Sheet drawer (`z-50` in `sheet.tsx`) so it
 * doesn't obscure the menu when open.
 */
export function StartSessionButton() {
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
