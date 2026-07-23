import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * Persistent CTA shown to authed, paying users on every page except the
 * chat surfaces themselves (`/you`, `/you/sessions/[slug]`), which already
 * have their own compose box docked at the bottom — see `app/layout.tsx`.
 * `env(safe-area-inset-bottom)` keeps it clear of iOS home-indicator/gesture
 * areas on top of the fixed offset from the viewport edge.
 */
export function StartSessionButton() {
	return (
		<div className="fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4">
			<Button
				size="lg"
				render={<Link href="/you" />}
				nativeButton={false}
				className="shadow-lg"
			>
				<MessageCircle /> Start session
			</Button>
		</div>
	);
}
