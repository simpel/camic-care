import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * Single-line nav for the slim deep-link page shell (#123): "← Back to chat
 * / <Page>" stands in for the old breadcrumb chain (Home / You / <Page>) and
 * the page-header block it lived in. Sits directly on the background — no
 * card, no border — since the slim persistent top bar (#104) already carries
 * the wordmark/account menu above it. The arrow is a functional wayfinding
 * cue (a navigational chevron), not decoration, so it's exempt from the
 * "no icon on non-primary controls" rule. `href` defaults to the main
 * thread — settings/billing pages point back to `/profile` instead.
 */
export function BackRow({ label, href = "/" }: { label: string; href?: string }) {
	return (
		<Link
			href={href}
			className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
		>
			<ArrowLeft className="size-3.5" aria-hidden />
			Back to chat
			<span className="text-muted-foreground/50">/</span>
			<span className="font-medium text-foreground">{label}</span>
		</Link>
	);
}
