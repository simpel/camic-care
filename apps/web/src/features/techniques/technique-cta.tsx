import { StartSessionTrigger } from "@/src/features/chat/start-session-trigger";

/**
 * Technique detail page CTA (#121, page-agnostic follow-up): opens a
 * session directly in the same dialog every other "start a session" trigger
 * in the app uses (`StartSessionTrigger`/`session-sheet.tsx`), rather than
 * sending the visitor through `/`'s landing composer first — the click
 * already says "start this", nothing left to confirm. Just the floating
 * positioning here; the gate-then-dialog logic itself lives in the shared
 * trigger.
 */
export function TechniqueCta({
	techniqueSlug,
	loggedIn,
}: {
	techniqueSlug: string;
	loggedIn: boolean;
}) {
	return (
		<div className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
			<StartSessionTrigger
				techniqueSlug={techniqueSlug}
				loggedIn={loggedIn}
				label="Start a session"
				size="lg"
			/>
		</div>
	);
}
