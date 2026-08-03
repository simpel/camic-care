import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * Technique detail page CTA (#121): prefilled composer entry point for both
 * logged-out and logged-in visitors. Points at `/` — same landing composer
 * the startpage uses — rather than `/you` directly: `/you` sits behind the
 * pre-launch gate (proxy.ts), so a logged-out visitor hitting it there would
 * get server-redirected to `/waitlist`, losing the prefill and skipping the
 * in-page `JoinWaitlistDialog` entirely. `/` is gate-bypassed and its
 * `HomepageComposer` already resolves `?technique=` into a prefilled
 * message and sends a logged-in visitor on to `/you` itself. The prefill is
 * editable, not auto-sent.
 */
export function TechniqueCta({ techniqueSlug }: { techniqueSlug: string }) {
	return (
		<Button
			render={<Link href={`/?technique=${techniqueSlug}`} />}
			nativeButton={false}
		>
			<ArrowUp />
			Ask about this in chat
		</Button>
	);
}
