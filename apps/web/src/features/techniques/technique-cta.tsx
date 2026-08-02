import Link from "next/link";
import { ArrowUp } from "lucide-react";
import { Button } from "@repo/ui/shadcn/components/ui/button";

/**
 * Technique detail page CTA (#121): prefilled composer entry point for both
 * logged-out and logged-in visitors. Logged-out users land on the homepage
 * composer (/?technique=), logged-in users on the main thread
 * (/you/session?technique=). The prefill is editable, not auto-sent.
 */
export function TechniqueCta({
	techniqueSlug,
	loggedIn,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
}) {
	const href = loggedIn
		? `/you/session?technique=${techniqueSlug}`
		: `/?technique=${techniqueSlug}`;

	return (
		<Button
			render={<Link href={href} />}
			nativeButton={false}
		>
			<ArrowUp />
			Ask about this in chat
		</Button>
	);
}
