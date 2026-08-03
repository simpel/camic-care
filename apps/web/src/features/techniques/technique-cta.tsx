import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * Technique detail page CTA (#121): prefilled composer entry point for both
 * logged-out and logged-in visitors. `/you` is the active thread and always
 * resolves `?technique=` into a contextual opener for a signed-in visitor;
 * a logged-out one is bounced from there straight back to the `/` landing
 * composer with the same query string, so the prefill survives either way.
 * The prefill is editable, not auto-sent.
 */
export function TechniqueCta({ techniqueSlug }: { techniqueSlug: string }) {
	return (
		<Button
			render={<Link href={`/you?technique=${techniqueSlug}`} />}
			nativeButton={false}
		>
			<ArrowUp />
			Ask about this in chat
		</Button>
	);
}
