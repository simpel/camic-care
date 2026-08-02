import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * Technique detail page CTA (#121): prefilled composer entry point for both
 * logged-out and logged-in visitors — `/` is the one persistent main thread
 * for a signed-in visitor and the composer-only startpage otherwise
 * (#102/#114), so `/?technique=` is the right destination either way. The
 * prefill is editable, not auto-sent.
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
